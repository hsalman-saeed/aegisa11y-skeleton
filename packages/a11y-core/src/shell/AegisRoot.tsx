import { useEffect, type ReactNode } from "react";
import { AnnouncerProvider } from "../announcer/LiveAnnouncer";
import { MotionProvider } from "../motion/MotionContext";
import { Router } from "../router/Router";
import type { ThemeName } from "../themes/tokens";

export interface AegisRootProps {
  theme: ThemeName;
  children: ReactNode;
  /** In-memory start path for tests; the browser path is used otherwise. */
  initialPath?: string | undefined;
  initialReducedMotion?: boolean | undefined;
  onReducedMotionChange?: ((on: boolean) => void) | undefined;
}

/** Applies the theme to <html> and provides routing, motion and announcements. */
export function AegisRoot({ theme, children, initialPath, initialReducedMotion, onReducedMotionChange }: AegisRootProps) {
  useEffect(() => {
    document.documentElement.dataset["theme"] = theme;
  }, [theme]);

  return (
    <Router initialPath={initialPath}>
      <MotionProvider initialSwitchOn={initialReducedMotion} onSwitchChange={onReducedMotionChange}>
        <AnnouncerProvider>{children}</AnnouncerProvider>
      </MotionProvider>
    </Router>
  );
}
