import { useId, type ComponentPropsWithRef, type MouseEvent, type ReactNode } from "react";

export type ButtonVariant = "primary" | "secondary" | "danger" | "link";

export interface ButtonProps extends Omit<ComponentPropsWithRef<"button">, "className" | "disabled" | "type" | "children"> {
  children: ReactNode;
  variant?: ButtonVariant | undefined;
  type?: "button" | "submit" | undefined;
  /**
   * Disabled buttons stay focusable and are marked with aria-disabled, so
   * keyboard and screen reader users can still find them and hear why.
   */
  disabled?: boolean | undefined;
  /** Visible text explaining why the button is disabled. */
  disabledReason?: string | undefined;
}

/**
 * The shared button. At least 24 by 24 CSS pixels (44 px tall by design),
 * themed focus ring, and an accessible disabled state with a reason.
 */
export function Button({
  children,
  variant = "primary",
  type = "button",
  disabled = false,
  disabledReason,
  onClick,
  "aria-describedby": ariaDescribedBy,
  ...rest
}: ButtonProps) {
  const reasonId = useId();
  const showReason = disabled && disabledReason !== undefined && disabledReason.length > 0;
  const describedBy = [ariaDescribedBy, showReason ? reasonId : undefined].filter(Boolean).join(" ") || undefined;

  const handleClick = (event: MouseEvent<HTMLButtonElement>): void => {
    if (disabled) {
      event.preventDefault();
      return;
    }
    onClick?.(event);
  };

  const button = (
    <button
      {...rest}
      type={type}
      className={`aegis-button aegis-button--${variant}`}
      aria-disabled={disabled ? true : undefined}
      aria-describedby={describedBy}
      onClick={handleClick}
    >
      {children}
    </button>
  );

  if (!showReason) return button;

  return (
    <span className="aegis-button-wrap">
      {button}
      <span id={reasonId} className="aegis-button__reason">
        {disabledReason}
      </span>
    </span>
  );
}
