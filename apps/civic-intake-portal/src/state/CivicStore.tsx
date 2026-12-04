import {
  STORAGE_KEYS,
  createIdGenerator,
  type DraftStorage,
  type IdGenerator,
} from "@aegis/a11y-core";
import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from "react";
import { SEEDED_REPORTS, type SeededReport } from "../fixtures/civic-fixtures";
import { INITIAL_REPORT, reportReducer, type ReportEvent, type ReportState } from "./report-machine";

/**
 * Holds the report form, the reports made on this device and the
 * preferences. Everything is stored through the shared draft storage
 * helper; nothing is ever sent anywhere.
 */

export type DraftNotice = "restored" | "discarded" | null;

export interface CivicPrefs {
  developerView: boolean;
  reducedMotion: boolean;
}

export interface CivicStore {
  report: ReportState;
  dispatch: (event: ReportEvent) => void;
  draftNotice: DraftNotice;
  dismissDraftNotice: () => void;
  storageAvailable: boolean;
  /** Reports created on this device, newest first. */
  localReports: readonly SeededReport[];
  /** Seeded demo reports plus local ones. */
  allReports: readonly SeededReport[];
  /** Submits the report under review. Returns the tracking ID and whether it was saved. */
  submit: () => { trackingId: string; saved: boolean } | null;
  lastSubmission: { trackingId: string; saved: boolean } | null;
  prefs: CivicPrefs;
  setPrefs: (prefs: Partial<CivicPrefs>) => void;
  clearData: () => void;
}

const StoreContext = createContext<CivicStore | null>(null);

const DEFAULT_PREFS: CivicPrefs = { developerView: false, reducedMotion: false };

const isReportList = (value: unknown): value is SeededReport[] =>
  Array.isArray(value) && value.every((r) => typeof r === "object" && r !== null && typeof (r as SeededReport).trackingId === "string");

const isPrefs = (value: unknown): value is CivicPrefs =>
  typeof value === "object" &&
  value !== null &&
  typeof (value as CivicPrefs).developerView === "boolean" &&
  typeof (value as CivicPrefs).reducedMotion === "boolean";

export interface CivicStoreProviderProps {
  storage: DraftStorage;
  children: ReactNode;
  /** Fixed seed for deterministic tracking IDs in tests. */
  idSeed?: number | undefined;
  /** Today's date as YYYY-MM-DD; injectable for tests. */
  today?: (() => string) | undefined;
}

interface Boot {
  report: ReportState;
  draftNotice: DraftNotice;
  storageAvailable: boolean;
}

const boot = (storage: DraftStorage): Boot => {
  const result = storage.read<ReportState>(STORAGE_KEYS.civicDraft);
  switch (result.status) {
    case "ok": {
      const restored = reportReducer(INITIAL_REPORT, { type: "RESTORE", state: result.data });
      if (restored === INITIAL_REPORT) {
        storage.remove(STORAGE_KEYS.civicDraft);
        return { report: INITIAL_REPORT, draftNotice: "discarded", storageAvailable: true };
      }
      return { report: restored, draftNotice: "restored", storageAvailable: true };
    }
    case "corrupt":
    case "unknown_version":
      return { report: INITIAL_REPORT, draftNotice: "discarded", storageAvailable: true };
    case "unavailable":
      return { report: INITIAL_REPORT, draftNotice: null, storageAvailable: false };
    default:
      return { report: INITIAL_REPORT, draftNotice: null, storageAvailable: true };
  }
};

const defaultToday = (): string => new Date().toISOString().slice(0, 10);

export function CivicStoreProvider({ storage, children, idSeed, today = defaultToday }: CivicStoreProviderProps) {
  const initial = useRef<Boot | null>(null);
  if (initial.current === null) initial.current = boot(storage);

  const [report, dispatch] = useReducer(reportReducer, initial.current.report);
  const [draftNotice, setDraftNotice] = useState<DraftNotice>(initial.current.draftNotice);
  const [storageAvailable] = useState(initial.current.storageAvailable);
  const [localReports, setLocalReports] = useState<readonly SeededReport[]>(() => {
    const r = storage.read<SeededReport[]>(STORAGE_KEYS.civicReports, isReportList);
    return r.status === "ok" ? r.data : [];
  });
  const [prefs, setPrefsState] = useState<CivicPrefs>(() => {
    const r = storage.read<CivicPrefs>(STORAGE_KEYS.civicPrefs, isPrefs);
    return r.status === "ok" ? r.data : DEFAULT_PREFS;
  });
  const [lastSubmission, setLastSubmission] = useState<CivicStore["lastSubmission"]>(null);
  const generator = useRef<IdGenerator>(createIdGenerator("civic", idSeed === undefined ? {} : { seed: idSeed }));

  // Keep the draft on this device while the form is in progress.
  useEffect(() => {
    if (report === INITIAL_REPORT || report.phase === "Submitted") return;
    storage.write(STORAGE_KEYS.civicDraft, report);
  }, [report, storage]);

  const allReports = useMemo(() => [...localReports, ...SEEDED_REPORTS], [localReports]);

  const submit = useCallback<CivicStore["submit"]>(() => {
    if (report.phase !== "Reviewing") return null;
    const taken = new Set(allReports.map((r) => r.trackingId));
    const trackingId = generator.current.next(taken);
    const next = reportReducer(report, { type: "SUBMIT", trackingId });
    if (next.phase !== "Submitted") return null;
    const record: SeededReport = {
      trackingId,
      categoryId: next.answers.categoryId,
      neighbourhoodId: next.answers.neighbourhoodId,
      severity: next.answers.severity === "" ? "low" : next.answers.severity,
      status: "Received",
      summary: next.answers.description.trim().slice(0, 80),
      lastUpdate: today(),
    };
    const updated = [record, ...localReports];
    const saved = storage.write(STORAGE_KEYS.civicReports, updated) === "ok";
    storage.remove(STORAGE_KEYS.civicDraft);
    setLocalReports(updated);
    dispatch({ type: "SUBMIT", trackingId });
    const outcome = { trackingId, saved };
    setLastSubmission(outcome);
    setDraftNotice(null);
    return outcome;
  }, [report, allReports, localReports, storage, today]);

  const setPrefs = useCallback(
    (partial: Partial<CivicPrefs>) => {
      setPrefsState((current) => {
        const next = { ...current, ...partial };
        storage.write(STORAGE_KEYS.civicPrefs, next);
        return next;
      });
    },
    [storage],
  );

  const clearData = useCallback(() => {
    storage.clearSurface("civic");
    setLocalReports([]);
    setPrefsState(DEFAULT_PREFS);
    setLastSubmission(null);
    setDraftNotice(null);
    dispatch({ type: "RESET" });
  }, [storage]);

  const value = useMemo<CivicStore>(
    () => ({
      report,
      dispatch,
      draftNotice,
      dismissDraftNotice: () => setDraftNotice(null),
      storageAvailable,
      localReports,
      allReports,
      submit,
      lastSubmission,
      prefs,
      setPrefs,
      clearData,
    }),
    [report, draftNotice, storageAvailable, localReports, allReports, submit, lastSubmission, prefs, setPrefs, clearData],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export const useCivic = (): CivicStore => {
  const value = useContext(StoreContext);
  if (!value) throw new Error("useCivic must be used inside <CivicStoreProvider>.");
  return value;
};
