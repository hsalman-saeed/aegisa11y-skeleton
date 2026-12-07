/**
 * Reads the proxy settings from the host environment and fails closed.
 * Any missing or placeholder value, a model or region other than the
 * approved ones, or a missing guardrail gives "not configured", and then
 * no model call is ever made. Values are never logged or returned.
 */

export interface ProxyEnvStrings {
  AWS_REGION?: string | undefined;
  BEDROCK_MODEL_ID?: string | undefined;
  BEDROCK_GUARDRAIL_ID?: string | undefined;
  BEDROCK_GUARDRAIL_VERSION?: string | undefined;
  AWS_ACCESS_KEY_ID?: string | undefined;
  AWS_SECRET_ACCESS_KEY?: string | undefined;
  CLIENT_KEY_SALT?: string | undefined;
  WORKBENCH_ORIGIN?: string | undefined;
}

export const APPROVED_REGION = "us-east-1";
/** The approved model in the approved region, or its US cross-region profile. Never a global profile. */
export const APPROVED_MODEL_IDS: ReadonlySet<string> = new Set(["amazon.nova-pro-v1:0", "us.amazon.nova-pro-v1:0"]);

export interface ProxyConfig {
  region: typeof APPROVED_REGION;
  modelId: string;
  guardrailId: string;
  guardrailVersion: string;
  accessKeyId: string;
  secretAccessKey: string;
  clientKeySalt: string;
}

export type ConfigResult = { ok: true; config: ProxyConfig } | { ok: false; reason: "not_configured" };

const PLACEHOLDER = /^REPLACE_WITH_/i;

const present = (value: string | undefined): value is string =>
  typeof value === "string" && value.trim().length > 0 && !PLACEHOLDER.test(value.trim());

/** True only for the approved model and region pair. */
export const isApprovedModel = (modelId: string | undefined, region: string | undefined): boolean =>
  typeof modelId === "string" && region === APPROVED_REGION && APPROVED_MODEL_IDS.has(modelId);

const GUARDRAIL_ID = /^(?:[a-z0-9]{1,64}|arn:aws:bedrock:us-east-1:\d{12}:guardrail\/[a-z0-9]{1,64})$/;
const GUARDRAIL_VERSION = /^(?:DRAFT|[1-9]\d{0,7})$/;

export const resolveConfig = (env: ProxyEnvStrings): ConfigResult => {
  const notConfigured: ConfigResult = { ok: false, reason: "not_configured" };
  const { AWS_REGION, BEDROCK_MODEL_ID, BEDROCK_GUARDRAIL_ID, BEDROCK_GUARDRAIL_VERSION } = env;
  if (!present(BEDROCK_GUARDRAIL_ID) || !present(BEDROCK_GUARDRAIL_VERSION)) return notConfigured;
  if (!GUARDRAIL_ID.test(BEDROCK_GUARDRAIL_ID.trim()) || !GUARDRAIL_VERSION.test(BEDROCK_GUARDRAIL_VERSION.trim())) {
    return notConfigured;
  }
  if (!isApprovedModel(BEDROCK_MODEL_ID?.trim(), AWS_REGION?.trim())) return notConfigured;
  if (!present(env.AWS_ACCESS_KEY_ID) || !present(env.AWS_SECRET_ACCESS_KEY) || !present(env.CLIENT_KEY_SALT)) {
    return notConfigured;
  }
  return {
    ok: true,
    config: {
      region: APPROVED_REGION,
      modelId: (BEDROCK_MODEL_ID ?? "").trim(),
      guardrailId: BEDROCK_GUARDRAIL_ID.trim(),
      guardrailVersion: BEDROCK_GUARDRAIL_VERSION.trim(),
      accessKeyId: env.AWS_ACCESS_KEY_ID.trim(),
      secretAccessKey: env.AWS_SECRET_ACCESS_KEY.trim(),
      clientKeySalt: env.CLIENT_KEY_SALT.trim(),
    },
  };
};

/** The Workbench origin for CORS, or null when it is missing or not a plain https origin (http only for localhost). */
export const resolveWorkbenchOrigin = (value: string | undefined): string | null => {
  if (!present(value)) return null;
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return null;
  }
  const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
  if (url.protocol !== "https:" && !(local && url.protocol === "http:")) return null;
  if (url.origin !== value.trim().replace(/\/$/, "")) return null;
  return url.origin;
};
