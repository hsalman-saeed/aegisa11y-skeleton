import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

/**
 * Reduced-motion state. Motion is reduced when the operating system asks
 * for it or when the person turns on the in-app switch. The switch sets
 * `data-reduced-motion="true"` on <html>, which the theme stylesheet uses
 * to set non-essential animation and transition durations to 0 ms.
 */
export interface MotionState {
  /** True when either the system setting or the in-app switch reduces motion. */
  reduced: boolean;
  /** True when the operating system asks for reduced motion. */
  systemReduced: boolean;
  /** The in-app switch value. */
  switchOn: boolean;
  setSwitchOn: (on: boolean) => void;
}

const MotionContext = createContext<MotionState | null>(null);

const QUERY = "(prefers-reduced-motion: reduce)";

const readSystemSetting = (): boolean =>
  typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(QUERY).matches;

export interface MotionProviderProps {
  children: ReactNode;
  /** Initial in-app switch value, for example from saved preferences. */
  initialSwitchOn?: boolean | undefined;
  onSwitchChange?: ((on: boolean) => void) | undefined;
}

export function MotionProvider({ children, initialSwitchOn = false, onSwitchChange }: MotionProviderProps) {
  const [switchOn, setSwitch] = useState(initialSwitchOn);
  const [systemReduced, setSystemReduced] = useState(readSystemSetting);

  useEffect(() => {
    if (typeof window.matchMedia !== "function") return undefined;
    const media = window.matchMedia(QUERY);
    const update = (): void => setSystemReduced(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (switchOn) {
      root.dataset["reducedMotion"] = "true";
    } else {
      delete root.dataset["reducedMotion"];
    }
  }, [switchOn]);

  const value = useMemo<MotionState>(
    () => ({
      reduced: switchOn || systemReduced,
      systemReduced,
      switchOn,
      setSwitchOn: (on: boolean) => {
        setSwitch(on);
        onSwitchChange?.(on);
      },
    }),
    [switchOn, systemReduced, onSwitchChange],
  );

  return <MotionContext.Provider value={value}>{children}</MotionContext.Provider>;
}

export const useMotion = (): MotionState => {
  const value = useContext(MotionContext);
  if (!value) throw new Error("useMotion must be used inside <MotionProvider>.");
  return value;
};
