/**
 * Talks to the advisor proxy, and only to it. With no proxy address set,
 * it answers locally and honestly: "not configured", or the simulated
 * outage when the simulator is on. Every failure maps to one of the nine
 * reasons, and no AI text is ever produced here.
 */
import {
  REASON_CODES,
  allLayers,
  type AdviseRequest,
  type AdviseResponse,
  type CapabilityResponse,
  type ReasonCode,
} from "@aegis/advisor-proxy/contract";

export interface AdvisorClient {
  /** True when requests go to a real proxy address. */
  readonly remote: boolean;
  capability(): Promise<CapabilityResponse>;
  advise(request: AdviseRequest): Promise<AdviseResponse>;
}

const CLIENT_TIMEOUT_MS = 35_000;

const localId = (): string => `local-${crypto.randomUUID()}`;

export const localReply = (reason: ReasonCode): AdviseResponse => ({
  ok: false,
  aiAvailable: false,
  reason,
  requestId: localId(),
  layers: reason === "simulated_unavailable" ? allLayers("Skipped (simulated)", "simulated") : allLayers("Not reached", "not_reached"),
});

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const LAYER_STATUSES = new Set(["Not reached", "Passed", "Blocked", "Failed", "Skipped (simulated)"]);

/** Shape check of a proxy reply at the trust boundary. */
export const isAdviseResponse = (value: unknown): value is AdviseResponse => {
  if (!isRecord(value) || typeof value["ok"] !== "boolean" || typeof value["aiAvailable"] !== "boolean") return false;
  if (typeof value["requestId"] !== "string" || !Array.isArray(value["layers"])) return false;
  if (value["reason"] !== undefined && !(REASON_CODES as readonly unknown[]).includes(value["reason"])) return false;
  if (!value["layers"].every((l) => isRecord(l) && [1, 2, 3].includes(l["layer"] as number) && LAYER_STATUSES.has(String(l["status"])) && typeof l["code"] === "string")) {
    return false;
  }
  const candidate = value["candidate"];
  if (value["ok"] === true) {
    if (!isRecord(candidate) || candidate["status"] !== "UNVERIFIED" || !Array.isArray(candidate["patch"])) return false;
    if (typeof candidate["explanation"] !== "string" || typeof candidate["limitations"] !== "string" || !Array.isArray(candidate["wcagCriteria"])) return false;
    return candidate["patch"].every(
      (e) => isRecord(e) && (e["file"] === "tsx" || e["file"] === "css") && typeof e["find"] === "string" && typeof e["replace"] === "string",
    );
  }
  return candidate === undefined && typeof value["reason"] === "string";
};

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export const createAdvisorClient = (baseUrl: string | null, fetchImpl: FetchLike = (input, init) => fetch(input, init)): AdvisorClient => {
  if (baseUrl === null) {
    return {
      remote: false,
      capability: async () => ({ aiAvailable: false, reason: "not_configured", requestId: localId() }),
      advise: async (request) => localReply(request.simulate === true ? "simulated_unavailable" : "not_configured"),
    };
  }
  const base = baseUrl.replace(/\/+$/, "");
  const call = async (path: string, init: RequestInit): Promise<unknown> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), CLIENT_TIMEOUT_MS);
    try {
      const response = await fetchImpl(`${base}${path}`, { ...init, signal: controller.signal, credentials: "omit" });
      return (await response.json()) as unknown;
    } finally {
      clearTimeout(timer);
    }
  };
  return {
    remote: true,
    async capability() {
      try {
        const value = await call("/v1/capability", { method: "GET" });
        if (isRecord(value) && typeof value["aiAvailable"] === "boolean" && typeof value["requestId"] === "string") {
          const reason = value["reason"];
          return {
            aiAvailable: value["aiAvailable"],
            requestId: value["requestId"],
            ...((REASON_CODES as readonly unknown[]).includes(reason) ? { reason: reason as ReasonCode } : {}),
          };
        }
      } catch {
        // falls through to unavailable
      }
      return { aiAvailable: false, reason: "unavailable", requestId: localId() };
    },
    async advise(request) {
      try {
        const value = await call("/v1/advise", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(request),
        });
        if (isAdviseResponse(value)) return value;
      } catch {
        // falls through to unavailable
      }
      return localReply("unavailable");
    },
  };
};

/** The proxy address from the build environment, or null when unset. */
export const configuredAdvisorUrl = (): string | null => {
  const env = (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env;
  const value = env?.["VITE_ADVISOR_URL"]?.trim();
  return value && /^https:\/\/|^http:\/\/localhost[:/]/.test(value) ? value : null;
};
