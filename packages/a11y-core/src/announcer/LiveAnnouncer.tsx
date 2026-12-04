import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";

/**
 * Two always-present live regions: one polite, one assertive. Status
 * changes are written here so screen readers announce them without
 * moving focus. Repeating the same message still announces it.
 */
export type Politeness = "polite" | "assertive";

export type Announce = (message: string, politeness?: Politeness) => void;

const AnnouncerContext = createContext<Announce | null>(null);

/** A no-break space toggled onto repeated messages so the region changes. */
const REPEAT_MARK = "\u00A0";

export function AnnouncerProvider({ children }: { children: ReactNode }) {
  const [polite, setPolite] = useState("");
  const [assertive, setAssertive] = useState("");
  const last = useRef<Record<Politeness, string>>({ polite: "", assertive: "" });

  const announce = useCallback<Announce>((message, politeness = "polite") => {
    const previous = last.current[politeness];
    const next = previous === message ? message + REPEAT_MARK : message;
    last.current[politeness] = next;
    if (politeness === "assertive") setAssertive(next);
    else setPolite(next);
  }, []);

  const value = useMemo(() => announce, [announce]);

  return (
    <AnnouncerContext.Provider value={value}>
      {children}
      <div className="aegis-visually-hidden" role="status" aria-live="polite" aria-atomic="true" data-testid="announcer-polite">
        {polite}
      </div>
      <div className="aegis-visually-hidden" role="alert" aria-live="assertive" aria-atomic="true" data-testid="announcer-assertive">
        {assertive}
      </div>
    </AnnouncerContext.Provider>
  );
}

export const useAnnounce = (): Announce => {
  const value = useContext(AnnouncerContext);
  if (!value) throw new Error("useAnnounce must be used inside <AnnouncerProvider>.");
  return value;
};
