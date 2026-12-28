import type { ComponentProps, KeyboardEvent, ReactNode, Ref } from "react";
import {
  CloseButton,
  Dialog,
  DialogBackdrop,
  DialogPanel,
} from "@headlessui/react";
import { X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { DialogScrollArea } from "../DialogScrollArea/DialogScrollArea";

export const DIALOG_CONTROL_CLASS =
  "grid size-9 place-items-center rounded-full border-0 bg-transparent p-0 text-white hover:bg-dialog-control-hover";

export function closeOnEscape(event: KeyboardEvent, onClose: () => void) {
  if (
    event.key !== "Escape" ||
    event.defaultPrevented ||
    event.nativeEvent.isComposing ||
    !(event.target instanceof Node) ||
    !event.currentTarget.contains(event.target)
  )
    return;
  event.preventDefault();
  event.stopPropagation();
  onClose();
}

export function DialogFrame({
  open,
  onClose,
  panelClassName = "w-dialog-default text-center",
  children,
}: {
  open: boolean;
  onClose: () => void;
  panelClassName?: string;
  children: ReactNode;
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      className="fixed inset-0 z-20"
      onKeyDown={(event) => closeOnEscape(event, onClose)}
    >
      <DialogBackdrop className="pointer-events-none fixed inset-0 bg-dialog-backdrop" />
      <DialogScrollArea>
        <DialogSurface className={panelClassName}>{children}</DialogSurface>
      </DialogScrollArea>
    </Dialog>
  );
}

export function DialogSurface({
  className = "",
  ...props
}: ComponentProps<typeof DialogPanel>) {
  return (
    <DialogPanel
      {...props}
      className={`profile-panel relative rounded-card border border-solid border-border-default bg-surface-raised p-6 ${className}`}
    />
  );
}

export function DialogClose({
  disabled = false,
  autoFocus = true,
  ref,
}: {
  disabled?: boolean;
  autoFocus?: boolean;
  ref?: Ref<HTMLButtonElement>;
} = {}) {
  const { t } = useTranslation("prototype");
  return (
    <CloseButton
      ref={ref}
      data-autofocus={autoFocus || undefined}
      className={`dialog-close absolute top-4 right-4 ${DIALOG_CONTROL_CLASS}`}
      aria-label={t("close")}
      disabled={disabled}
    >
      <X size={20} aria-hidden="true" />
    </CloseButton>
  );
}
