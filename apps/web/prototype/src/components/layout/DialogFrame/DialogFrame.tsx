import type { ReactNode } from "react";
import {
  CloseButton,
  Dialog,
  DialogBackdrop,
  DialogPanel,
} from "@headlessui/react";
import { X } from "lucide-react";
import { DialogScrollArea } from "../DialogScrollArea/DialogScrollArea";

export function DialogFrame({
  open,
  onClose,
  panelClassName = "",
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
          className={`profile-panel relative w-dialog-default rounded-card border border-solid border-border-default bg-surface-raised p-6 text-center ${panelClassName}`}
        >
          {children}
        </DialogPanel>
      </DialogScrollArea>
    </Dialog>
  );
}

export function DialogClose() {
  return (
    <CloseButton className="dialog-close" aria-label="Close">
      <X size={20} aria-hidden="true" />
    </CloseButton>
  );
}
