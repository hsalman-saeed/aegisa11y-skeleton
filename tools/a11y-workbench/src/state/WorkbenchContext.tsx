import { STORAGE_KEYS, type DraftStorage } from "@aegis/a11y-core";
import type { CapabilityResponse } from "@aegis/advisor-proxy/contract";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { AdvisorClient } from "../advisor/client";
import { readAudit, type AuditEvent } from "../advisor/audit";
import type { AssistantLoader } from "../agent/mount";
import type { SandboxFactory } from "../sandbox/host";

/**
 * Shared Workbench services: local storage, the sandbox factory, the
 * advisor client and the loader of the bring-your-own-key assistant. Tests
 * pass fakes for the sandbox and the advisor, and no assistant loader.
 */
export interface WorkbenchServices {
  storage: DraftStorage;
  sandboxFactory: SandboxFactory;
  advisor: AdvisorClient;
  assistantLoader?: AssistantLoader | undefined;
}

export interface WorkbenchPrefs {
  reducedMotion: boolean;
}

interface WorkbenchState extends WorkbenchServices {
  capability: CapabilityResponse | null;
  prefs: WorkbenchPrefs;
  setPrefs: (next: Partial<WorkbenchPrefs>) => void;
  audit: AuditEvent[];
  setAudit: (events: AuditEvent[]) => void;
  clearData: () => void;
  /** Changes every time local data is cleared, so pages can reload what they show. */
  dataVersion: number;
}

const Context = createContext<WorkbenchState | null>(null);

const isPrefs = (value: unknown): value is WorkbenchPrefs =>
  typeof value === "object" && value !== null && typeof (value as Record<string, unknown>)["reducedMotion"] === "boolean";

export function WorkbenchProvider({ services, children }: { services: WorkbenchServices; children: ReactNode }) {
  const { storage, advisor } = services;
  const [capability, setCapability] = useState<CapabilityResponse | null>(null);
  const [prefs, setPrefsState] = useState<WorkbenchPrefs>(() => {
    const read = storage.read<WorkbenchPrefs>(STORAGE_KEYS.workbenchPrefs, isPrefs);
    return read.status === "ok" ? read.data : { reducedMotion: false };
  });
  const [audit, setAudit] = useState<AuditEvent[]>(() => readAudit(storage));
  const [dataVersion, setDataVersion] = useState(0);

  useEffect(() => {
    let live = true;
    void advisor.capability().then((result) => {
      if (live) setCapability(result);
    });
    return () => {
      live = false;
    };
  }, [advisor]);

  const setPrefs = useCallback(
    (next: Partial<WorkbenchPrefs>) => {
      setPrefsState((current) => {
        const merged = { ...current, ...next };
        storage.write(STORAGE_KEYS.workbenchPrefs, merged);
        return merged;
      });
    },
    [storage],
  );

  const clearData = useCallback(() => {
    storage.clearSurface("workbench");
    setPrefsState({ reducedMotion: false });
    setAudit([]);
    setDataVersion((v) => v + 1);
  }, [storage]);

  const value = useMemo<WorkbenchState>(
    () => ({ ...services, capability, prefs, setPrefs, audit, setAudit, clearData, dataVersion }),
    [services, capability, prefs, setPrefs, audit, clearData, dataVersion],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export const useWorkbench = (): WorkbenchState => {
  const value = useContext(Context);
  if (!value) throw new Error("useWorkbench must be used inside <WorkbenchProvider>.");
  return value;
};
