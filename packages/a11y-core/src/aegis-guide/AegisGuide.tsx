import { useMotion } from "../motion/MotionContext";

/**
 * The Aegis Guide figure for developer surfaces. Purely decorative: it is
 * hidden from assistive technology and never focusable. It floats gently
 * only when motion is allowed; the stylesheet also stops it when the
 * system or the in-app switch asks for reduced motion.
 */
export function AegisGuide() {
  const { reduced } = useMotion();
  return (
    <svg
      className={reduced ? "aegis-guide" : "aegis-guide aegis-guide--animated"}
      viewBox="0 0 64 64"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M32 6c-11 0-20 9-20 20v28l6-5 7 5 7-5 7 5 7-5 6 5V26C52 15 43 6 32 6z"
        fill="currentColor"
        opacity="0.9"
      />
      <circle cx="25" cy="27" r="4" fill="var(--aegis-bg)" />
      <circle cx="39" cy="27" r="4" fill="var(--aegis-bg)" />
      <path d="M24 38c5 4 11 4 16 0" stroke="var(--aegis-bg)" strokeWidth="3" fill="none" strokeLinecap="round" />
    </svg>
  );
}
