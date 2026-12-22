import type { ReactNode, Ref } from "react";
import { MenuItems } from "@headlessui/react";
import { ScrollArea } from "../../layout/ScrollArea/ScrollArea";
import { FloatingPanel } from "../FloatingPanel/FloatingPanel";

export function MenuPanel({
  ref,
  anchor = "bottom start",
  children,
}: {
  ref?: Ref<HTMLDivElement>;
  anchor?: "bottom start" | "bottom end";
  children: ReactNode;
}) {
  return (
    <FloatingPanel>
      <MenuItems
        as={ScrollArea}
        ref={ref}
        anchor={anchor}
        className="min-w-menu-min-width overflow-auto rounded-xl border border-solid border-border-default bg-surface-raised p-1.5 shadow-menu"
      >
        {children}
      </MenuItems>
    </FloatingPanel>
  );
}
