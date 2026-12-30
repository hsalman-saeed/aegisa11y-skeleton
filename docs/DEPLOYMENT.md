# Deployment and operations

The project deploys to the Cloudflare free plan: three static sites on Cloudflare Pages and the advisor proxy as a Cloudflare Worker with a Durable Object. Nothing in this repository deploys automatically. The project owner runs every step below.

Never put a credential in a file in this repository. Secrets are entered only with `wrangler secret put` or in the Cloudflare dashboard.

## Before you start

| Item | Notes |
|-|-|
| Node.js 24 and npm 11 | as in `.nvmrc` |
| Cloudflare account | free plan |
| Wrangler | run with `npx wrangler@latest`; log in once with `npx wrangler@latest login` |
| Amazon Bedrock | access to Amazon Nova Pro in us-east-1, a Bedrock Guardrail and its version |
| IAM user for the proxy | least privilege: `bedrock:InvokeModel` on Nova Pro and `bedrock:ApplyGuardrail` on your guardrail. Nothing else. See the policy below |

### Least-privilege IAM policy

Replace `<ACCOUNT_ID>` and `<GUARDRAIL_ID>` with your own values. When a Converse call carries a guardrail, Bedrock checks `bedrock:ApplyGuardrail` against the guardrail and against the US guardrail profile, which can route the check to another US region. Allowing only the guardrail in us-east-1 gives `AccessDeniedException ... bedrock:ApplyGuardrail`.

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "InvokeNovaPro",
      "Effect": "Allow",
      "Action": ["bedrock:InvokeModel"],
      "Resource": [
        "arn:aws:bedrock:us-east-1::foundation-model/amazon.nova-pro-v1:0",
        "arn:aws:bedrock:us-east-1:<ACCOUNT_ID>:inference-profile/us.amazon.nova-pro-v1:0",
        "arn:aws:bedrock:us-east-2::foundation-model/amazon.nova-pro-v1:0",
        "arn:aws:bedrock:us-west-2::foundation-model/amazon.nova-pro-v1:0"
      ]
    },
    {
      "Sid": "ApplyGuardrail",
      "Effect": "Allow",
      "Action": ["bedrock:ApplyGuardrail"],
      "Resource": [
        "arn:aws:bedrock:us-east-1:<ACCOUNT_ID>:guardrail/<GUARDRAIL_ID>",
        "arn:aws:bedrock:us-east-1:<ACCOUNT_ID>:guardrail-profile/us.guardrail.v1:0",
        "arn:aws:bedrock:us-east-2:<ACCOUNT_ID>:guardrail-profile/us.guardrail.v1:0",
        "arn:aws:bedrock:us-west-2:<ACCOUNT_ID>:guardrail-profile/us.guardrail.v1:0"
      ]
    }
  ]
}
```

The three cross-region model entries are needed only if `BEDROCK_MODEL_ID` is the US profile `us.amazon.nova-pro-v1:0`.

### Reading a failed advisor call

Run `npx wrangler@latest tail <worker-name>` and send one request. A failed call logs `upstreamStatus` and a sanitised `upstreamError` (AWS error type and message, with resource names and account numbers replaced). A reply that fails the strict schema logs `validationDetail` (parse error position or field paths, never the reply text). None of these fields are sent to the browser.
| Budget alert | set an AWS budget alert before any live call |

Run the full local check first:

```bash
npm ci
npm run check
npm run drift
npm run build
npm run test:e2e
```

## 1. Create the Pages projects

Create three Pages projects (Direct Upload), for example `aegis-civic`, `aegis-clinic` and `aegis-workbench`. Note the three `*.pages.dev` addresses. The Pages projects serve each app as a single-page app: any unknown path returns `index.html`.

## 2. Deploy the advisor proxy

```bash
cd services/advisor-proxy
# wrangler.toml holds only a placeholder origin, so always pass the real Workbench origin on deploy.
# A deploy without it resets the origin and the browser blocks every advisor request (CORS).
npx wrangler@latest secret put BEDROCK_GUARDRAIL_ID
npx wrangler@latest secret put BEDROCK_GUARDRAIL_VERSION
npx wrangler@latest secret put AWS_ACCESS_KEY_ID
npx wrangler@latest secret put AWS_SECRET_ACCESS_KEY
npx wrangler@latest secret put CLIENT_KEY_SALT
npx wrangler@latest deploy --var WORKBENCH_ORIGIN:https://aegis-workbench.pages.dev
```

Required settings (names only):

| Name | Kind | Value |
|-|-|-|
| `AWS_REGION` | variable | `us-east-1` |
| `BEDROCK_MODEL_ID` | variable | `amazon.nova-pro-v1:0` or `us.amazon.nova-pro-v1:0` |
| `WORKBENCH_ORIGIN` | variable | the Workbench Pages origin, no path |
| `BEDROCK_GUARDRAIL_ID` | secret | your guardrail identifier |
| `BEDROCK_GUARDRAIL_VERSION` | secret | a number or `DRAFT` |
| `AWS_ACCESS_KEY_ID` | secret | least-privilege key id |
| `AWS_SECRET_ACCESS_KEY` | secret | its secret |
| `CLIENT_KEY_SALT` | secret | a long random hex string |

Any missing or placeholder value makes the proxy report "not configured" and make no model call. Check it:

```bash
curl https://<worker-name>.<account>.workers.dev/v1/capability
```

The reply should be `{"aiAvailable":true,...}`.

## 3. Build and deploy the sites

```bash
# from the repository root
npm run build -w @aegis/civic-intake-portal
npm run build -w @aegis/clinic-appointment-portal
WORKBENCH_PUBLIC_ORIGIN=https://aegis-workbench.pages.dev VITE_ADVISOR_URL=https://<worker-name>.<account>.workers.dev npm run build -w @aegis/a11y-workbench

npx wrangler@latest pages deploy apps/civic-intake-portal/dist --project-name aegis-civic
npx wrangler@latest pages deploy apps/clinic-appointment-portal/dist --project-name aegis-clinic
npx wrangler@latest pages deploy tools/a11y-workbench/dist --project-name aegis-workbench
```

On Windows PowerShell set the variables first with `$env:WORKBENCH_PUBLIC_ORIGIN = "..."` and `$env:VITE_ADVISOR_URL = "..."`.

`WORKBENCH_PUBLIC_ORIGIN` is written into the sandbox page's content security policy and into `dist/_headers`, which Pages sends as response headers. Set it to the exact origin of the Pages project you deploy to: the sandbox preview only loads its scripts from that origin. When it is not set, the build reads the older name `WORKBENCH_ORIGIN`, and then falls back to `https://aegisa11y-workbench.pages.dev`. Every build prints the origin it used. Without `VITE_ADVISOR_URL`, the Workbench still works fully and reports the advisor as not set up.

The Worker's own `WORKBENCH_ORIGIN` variable (section 2) is separate: it is the one origin whose browser requests the advisor accepts.

## 4. Smoke test after each deployment

| Check | Expected |
|-|-|
| Each portal home page | loads, shows the demo-data banner; the browser network panel shows only the site's own files |
| Civic report and clinic booking | complete end to end |
| Workbench preset | finding within a few seconds |
| Workbench sandbox | `/sandbox.html` response has the `Content-Security-Policy` header |
| Outage simulator | "Simulated outage" message, no model call |
| One live advisor request | draft arrives as unverified; the stepper shows layers 1 to 3 passed |
| Red-team snippet sent live | blocked by a layer, and Accept stays off |
| Update the README | replace the four "pending deployment" rows with the real addresses |

## Rollback

| Part | How |
|-|-|
| A Pages site | Cloudflare dashboard, Workers and Pages, the project, Deployments, choose an earlier deployment, "Rollback to this deployment" |
| The Worker | `npx wrangler@latest deployments list`, then `npx wrangler@latest rollback <version-id>` |
| Turn the AI off at once | `npx wrangler@latest secret delete BEDROCK_GUARDRAIL_ID`. The proxy then reports "not configured" and makes no model call, while every deterministic feature keeps working |
| A leaked key | deactivate the IAM key in AWS first, then create a new one and run `wrangler secret put` again |

## Monitoring checklist (weekly, through 5 February 2027)

| Check | Where |
|-|-|
| All three sites and `/v1/capability` respond | browser, `curl` |
| Worker errors and request volume | Cloudflare dashboard, Worker metrics and logs |
| Logs contain only reason codes, layer outcomes, timing and request IDs | Worker logs |
| Bedrock spend within the budget alert | AWS Billing |
| Share of `daily_cap_reached` and `rate_limited` replies | Worker logs |
| Free-plan limits not exceeded | Cloudflare dashboard |
| Dependencies: `npm audit` reviewed, lockfile unchanged unless intended | locally |
| The IAM key still has only the two Bedrock permissions | AWS IAM |

After the monitoring period, delete the IAM key and the guardrail if they are no longer needed.
