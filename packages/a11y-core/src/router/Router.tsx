import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from "react";

/**
 * A small client-side router for the portals. It uses the History API in
 * the browser and an in-memory path in tests. After every navigation it
 * moves focus to the page heading so keyboard and screen reader users
 * start at the new content.
 */
export interface RouterState {
  path: string;
  navigate: (to: string, options?: { replace?: boolean }) => void;
}

const RouterContext = createContext<RouterState | null>(null);

export interface RouterProps {
  children: ReactNode;
  /** When set, the router keeps the path in memory (tests and previews). */
  initialPath?: string | undefined;
}

const focusPageStart = (): void => {
  const main = document.getElementById("main-content");
  if (!main) return;
  const heading = main.querySelector("h1");
  if (heading instanceof HTMLElement) {
    if (!heading.hasAttribute("tabindex")) heading.setAttribute("tabindex", "-1");
    heading.focus();
    return;
  }
  main.focus();
};

export function Router({ children, initialPath }: RouterProps) {
  const memory = initialPath !== undefined;
  const [path, setPath] = useState<string>(() => initialPath ?? window.location.pathname);
  const navigated = useRef(false);

  useEffect(() => {
    if (memory) return undefined;
    const onPopState = (): void => {
      navigated.current = true;
      setPath(window.location.pathname);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [memory]);

  useEffect(() => {
    if (!navigated.current) return;
    navigated.current = false;
    focusPageStart();
  }, [path]);

  const navigate = useCallback<RouterState["navigate"]>(
    (to, options) => {
      if (!memory) {
        if (options?.replace) window.history.replaceState(null, "", to);
        else window.history.pushState(null, "", to);
      }
      navigated.current = true;
      setPath(to);
    },
    [memory],
  );

  const value = useMemo(() => ({ path, navigate }), [path, navigate]);
  return <RouterContext.Provider value={value}>{children}</RouterContext.Provider>;
}

export const useRouter = (): RouterState => {
  const value = useContext(RouterContext);
  if (!value) throw new Error("useRouter must be used inside <Router>.");
  return value;
};

export interface LinkProps {
  to: string;
  children: ReactNode;
  className?: string | undefined;
  /** Marks the link as the current page for assistive technology. */
  current?: boolean | undefined;
  /** Runs before the router navigates, for example to set the form step. */
  onNavigate?: (() => void) | undefined;
}

/** An ordinary link that navigates without a page reload. */
export function Link({ to, children, className, current, onNavigate }: LinkProps) {
  const { navigate } = useRouter();
  const onClick = (event: MouseEvent<HTMLAnchorElement>): void => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }
    if (to.startsWith("#")) return;
    event.preventDefault();
    onNavigate?.();
    navigate(to);
  };
  return (
    <a href={to} className={className} aria-current={current ? "page" : undefined} onClick={onClick}>
      {children}
    </a>
  );
}
