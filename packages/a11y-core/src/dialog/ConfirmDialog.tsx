import * as Dialog from "@radix-ui/react-dialog";
import { useState, type ReactNode } from "react";
import { Button, type ButtonVariant } from "../button/Button";

export interface ConfirmDialogProps {
  /** Text of the button that opens the dialog. Focus returns to it on close. */
  triggerLabel: string;
  triggerVariant?: ButtonVariant | undefined;
  title: string;
  description: ReactNode;
  confirmLabel: string;
  cancelLabel?: string | undefined;
  confirmVariant?: ButtonVariant | undefined;
  onConfirm: () => void;
  /** Controlled open state, for tests and previews. */
  open?: boolean | undefined;
  onOpenChange?: ((open: boolean) => void) | undefined;
}

/**
 * A modal confirmation built on Radix Dialog: focus is trapped inside,
 * Escape closes it and focus returns to the trigger. The safe choice
 * (cancel) receives focus first.
 */
export function ConfirmDialog({
  triggerLabel,
  triggerVariant = "secondary",
  title,
  description,
  confirmLabel,
  cancelLabel = "Cancel",
  confirmVariant = "danger",
  onConfirm,
  open,
  onOpenChange,
}: ConfirmDialogProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const isOpen = open ?? internalOpen;
  const setOpen = (next: boolean): void => {
    if (open === undefined) setInternalOpen(next);
    onOpenChange?.(next);
  };

  return (
    <Dialog.Root open={isOpen} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <Button variant={triggerVariant}>{triggerLabel}</Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="aegis-dialog__overlay" />
        <Dialog.Content className="aegis-dialog__content">
          <Dialog.Title className="aegis-dialog__title">{title}</Dialog.Title>
          <Dialog.Description asChild>
            <div>{typeof description === "string" ? <p>{description}</p> : description}</div>
          </Dialog.Description>
          <div className="aegis-button-row">
            <Dialog.Close asChild>
              <Button variant="secondary">{cancelLabel}</Button>
            </Dialog.Close>
            <Button
              variant={confirmVariant}
              onClick={() => {
                onConfirm();
                setOpen(false);
              }}
            >
              {confirmLabel}
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
