import type { ReactNode } from "react";
import {
  CloseButton,
  Dialog,
  DialogBackdrop,
  DialogPanel,
} from "@headlessui/react";
import { X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { DialogScrollArea } from "../DialogScrollArea/DialogScrollArea";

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
    <Dialog open={open} onClose={onClose} className="fixed inset-0 z-20">
      <DialogBackdrop className="pointer-events-none fixed inset-0 bg-dialog-backdrop" />
      <DialogScrollArea>
        <DialogPanel
          className={`profile-panel relative rounded-card border border-solid border-border-default bg-surface-raised p-6 ${panelClassName}`}
        >
          {children}
        </DialogPanel>
      </DialogScrollArea>
    </Dialog>
  );
}

export function DialogClose({ disabled = false }: { disabled?: boolean } = {}) {
  const { t } = useTranslation("prototype");
  return (
    <CloseButton
      className="dialog-close absolute top-4 right-4 grid size-9 place-items-center rounded-full border-0 bg-transparent p-0 text-white hover:bg-dialog-control-hover"
      aria-label={t("close")}
      disabled={disabled}
    >
      <X size={20} aria-hidden="true" />
    </CloseButton>
  );
}
