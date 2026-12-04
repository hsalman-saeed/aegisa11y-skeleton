import type { ReactNode } from "react";

export type NoticeTone = "info" | "warning" | "success" | "error" | "banner";

const TONE_LABEL: Record<NoticeTone, string> = {
  info: "Information",
  warning: "Important",
  success: "Done",
  error: "Error",
  banner: "Demo",
};

export interface NoticeProps {
  tone?: NoticeTone | undefined;
  /** Optional bold heading text shown before the body. */
  title?: string | undefined;
  children: ReactNode;
  /** Overrides the visible tone label, for example "Draft". */
  label?: string | undefined;
  id?: string | undefined;
}

/**
 * A boxed message. The tone is shown as a visible word and a border
 * shape as well as colour, so it never relies on colour alone.
 * Dynamic changes are announced through the live announcer, not here.
 */
export function Notice({ tone = "info", title, children, label, id }: NoticeProps) {
  return (
    <div id={id} className={`aegis-notice aegis-notice--${tone}`}>
      <p className="aegis-notice__title">
        <span className="aegis-notice__label">{label ?? TONE_LABEL[tone]}:</span> {title ? <strong>{title}</strong> : null}
      </p>
      <div className="aegis-notice__body">{typeof children === "string" ? <p>{children}</p> : children}</div>
    </div>
  );
}
