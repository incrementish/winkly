import type { CSSProperties, ReactNode, Ref } from "react";
import { MenuItems } from "@headlessui/react";
import { ScrollArea } from "../../layout/ScrollArea/ScrollArea";
import { FloatingPanel } from "../FloatingPanel/FloatingPanel";

export function MenuPanel({
  ref,
  anchor = "bottom start",
  modal = false,
  style,
  portal,
  children,
}: {
  ref?: Ref<HTMLDivElement>;
  anchor?: "bottom start" | "bottom end" | null;
  modal?: boolean;
  style?: CSSProperties;
  portal?: boolean;
  children: ReactNode;
}) {
  return (
    <FloatingPanel>
      <MenuItems
        as={ScrollArea}
        ref={ref}
        anchor={anchor ?? undefined}
        modal={modal}
        portal={portal}
        style={style}
        className="scroll-inset z-50 min-w-menu-min-width overflow-auto rounded-xl border border-solid border-border-default bg-surface-raised p-1.5 shadow-menu"
      >
        {children}
      </MenuItems>
    </FloatingPanel>
  );
}
