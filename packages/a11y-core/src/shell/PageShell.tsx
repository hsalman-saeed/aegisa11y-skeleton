import { useEffect, useRef, type ReactNode } from "react";
import { Link, useRouter } from "../router/Router";

export interface NavItem {
  to: string;
  label: string;
}

export interface PageShellProps {
  /** Page title. The document title becomes "title – siteName" so every page title is unique. */
  title: string;
  siteName: string;
  navLabel?: string | undefined;
  nav?: readonly NavItem[] | undefined;
  /** Notices shown on every page, below the header (for example the demo-data banner). */
  notices?: ReactNode;
  footer?: ReactNode;
  /** Optional complementary content after main, such as the developer layer. */
  aside?: ReactNode;
  children: ReactNode;
}

export const SKIP_LINK_TEXT = "Skip to main content";
export const MAIN_CONTENT_ID = "main-content";

/**
 * Page frame: skip link first, then header, navigation, main and footer
 * landmarks. Sets the document title and keeps the scroll padding equal
 * to the header height so a focused element is never hidden under it.
 */
export function PageShell({ title, siteName, navLabel = "Main", nav = [], notices, footer, aside, children }: PageShellProps) {
  const { path } = useRouter();
  const headerRef = useRef<HTMLElement>(null);

  if (title.trim().length === 0) throw new Error("PageShell needs a non-empty title.");

  useEffect(() => {
    document.title = `${title} – ${siteName}`;
  }, [title, siteName]);

  useEffect(() => {
    const header = headerRef.current;
    if (!header || typeof ResizeObserver !== "function") return undefined;
    const root = document.documentElement;
    const update = (): void => {
      const sticky = window.getComputedStyle(header).position === "sticky";
      root.style.setProperty("--aegis-header-height", `${sticky ? header.offsetHeight : 0}px`);
    };
    const observer = new ResizeObserver(update);
    observer.observe(header);
    update();
    return () => observer.disconnect();
  }, []);

  return (
    <>
      <a className="aegis-skip-link" href={`#${MAIN_CONTENT_ID}`}>
        {SKIP_LINK_TEXT}
      </a>
      <header ref={headerRef} className="aegis-header">
        <div className="aegis-header__inner">
          <Link to="/" className="aegis-header__site">
            {siteName}
          </Link>
          {nav.length > 0 ? (
            <nav aria-label={navLabel}>
              <ul className="aegis-nav__list">
                {nav.map((item) => (
                  <li key={item.to}>
                    <Link to={item.to} className="aegis-nav__link" current={isCurrent(path, item.to)}>
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ) : null}
        </div>
      </header>
      {notices ? (
        <div className="aegis-notices" role="region" aria-label="Service notices">
          {notices}
        </div>
      ) : null}
      <main id={MAIN_CONTENT_ID} className="aegis-main" tabIndex={-1}>
        {children}
      </main>
      {aside}
      <footer className="aegis-footer">
        <div className="aegis-footer__inner">{footer}</div>
      </footer>
    </>
  );
}

const isCurrent = (path: string, to: string): boolean =>
  to === "/" ? path === "/" : path === to || path.startsWith(`${to}/`);
