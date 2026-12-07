/**
 * Test doubles for the Workbench: in-memory storage, a fake sandbox that
 * records what it was asked to render, and scripted advisor clients.
 * No network, no real frame and no AI call is used.
 */
import { createDraftStorage, type StorageLike } from "@aegis/a11y-core";
import type { AdviseRequest, AdviseResponse, CapabilityResponse } from "@aegis/advisor-proxy/contract";
import type { AdvisorClient } from "./advisor/client";
import type { AxeSummary, PropertySummary } from "./sandbox/protocol";
import type { AttachedImage, CaptureOutcome, Sandbox, SandboxFactory, SandboxOutcome } from "./sandbox/host";

export class MemoryStorage implements StorageLike {
  readonly map = new Map<string, string>();
  get length(): number {
    return this.map.size;
  }
  key(index: number): string | null {
    return [...this.map.keys()][index] ?? null;
  }
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

export const CLEAN_AXE: AxeSummary = { violations: [], passes: 12, incomplete: 1 };
export const CLEAN_PROPERTIES: PropertySummary = { runs: 50, checked: 2, failures: [] };

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13];
export const TEST_IMAGE: AttachedImage = { mime: "image/png", base64: btoa(String.fromCharCode(...PNG)), bytes: PNG.length, source: "capture" };

export interface FakeSandbox extends Sandbox {
  renders: { tsx: string; css: string }[];
  next: SandboxOutcome;
  captureResult: CaptureOutcome;
}

export const fakeSandboxFactory = (): { factory: SandboxFactory; sandbox: FakeSandbox } => {
  const sandbox: FakeSandbox = {
    renders: [],
    next: { kind: "result", axe: CLEAN_AXE, properties: CLEAN_PROPERTIES, renderError: null },
    captureResult: { kind: "image", image: TEST_IMAGE },
    async render(tsx, css) {
      sandbox.renders.push({ tsx, css });
      return sandbox.next;
    },
    async capture() {
      return sandbox.captureResult;
    },
    destroy() {
      // nothing to clean up
    },
  };
  return { factory: () => sandbox, sandbox };
};

export const scriptedAdvisor = (
  reply: (request: AdviseRequest) => AdviseResponse,
  capability: CapabilityResponse = { aiAvailable: true, requestId: "cap" },
): AdvisorClient & { requests: AdviseRequest[] } => {
  const requests: AdviseRequest[] = [];
  return {
    remote: true,
    requests,
    capability: async () => capability,
    advise: async (request) => {
      requests.push(request);
      return reply(request);
    },
  };
};

export const memoryServices = () => {
  const raw = new MemoryStorage();
  return { raw, storage: createDraftStorage(raw) };
};
