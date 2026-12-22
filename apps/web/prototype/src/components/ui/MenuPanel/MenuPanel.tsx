import type { ReactNode, Ref } from "react";
import { MenuItems } from "@headlessui/react";
import { ScrollArea } from "../../layout/ScrollArea/ScrollArea";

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
    <MenuItems
      as={ScrollArea}
      ref={ref}
      anchor={anchor}
      className="dropdown-panel message-menu min-w-[min(175px,calc(100vw-24px))] overflow-auto rounded-xl border border-solid border-border-default bg-surface-raised p-1.5 shadow-menu"
    >
      {children}
    </MenuItems>
  );
}
