import { Dialog, DialogPanel } from "@headlessui/react";
import clsx from "clsx";
import type { ReactNode } from "react";

import { Backdrop, PanelHeader } from "../../ui/Modal/Modal";
import { closeOnEscape } from "../../../../components/layout/DialogFrame/DialogFrame";
import { ScrollArea } from "../../../../components/layout/ScrollArea/ScrollArea";

// A panel that slides in from the right (or the left) over the page.
export function SideDrawer({
  open,
  title,
  onClose,
  side = "right",
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  side?: "left" | "right";
  children: ReactNode;
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      onKeyDown={(event) => closeOnEscape(event, onClose)}
      className="relative z-40"
    >
      <Backdrop />
      <div
        className={clsx(
          "fixed inset-0 flex",
          side === "left" ? "justify-start" : "justify-end",
        )}
      >
        <DialogPanel
          transition
          className={clsx(
            "flex h-full w-72 max-w-[85vw] flex-col border-solid border-border-default bg-surface-raised transition-transform duration-200",
            side === "left"
              ? "border-r data-closed:-translate-x-full"
              : "border-l data-closed:translate-x-full",
          )}
        >
          <ScrollArea className="min-h-0 flex-1 [&_.scroll-content]:space-y-4 [&_.scroll-content]:p-4">
            <PanelHeader title={title} onClose={onClose} compact />
            {children}
          </ScrollArea>
        </DialogPanel>
      </div>
    </Dialog>
  );
}
