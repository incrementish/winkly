import { useEffect, useRef, type ReactNode, type RefObject } from "react";
import { Menu, MenuButton, MenuItems } from "@headlessui/react";
import { ScrollArea } from "../../layout/ScrollArea/ScrollArea";

export const menuPanelClassName =
  "dropdown-panel message-menu min-w-[min(175px,calc(100vw-24px))] overflow-auto rounded-xl border border-solid border-[#5a5a60] bg-[#38393b] p-1.5 shadow-[0_8px_24px_#0007]";

function MenuPointerDismissal({
  open,
  buttonRef,
  itemsRef,
}: {
  open: boolean;
  buttonRef: RefObject<HTMLButtonElement | null>;
  itemsRef: RefObject<HTMLDivElement | null>;
}) {
  useEffect(() => {
    if (!open) return;
    let startedOutside = false;
    function onPointerDown(event: PointerEvent) {
      const target = event.target;
      startedOutside =
        target instanceof Node &&
        !buttonRef.current?.contains(target) &&
        !itemsRef.current?.contains(target);
    }
    function onPointerUp() {
      if (!startedOutside) return;
      startedOutside = false;
      const button = buttonRef.current;
      // Headless UI also restores focus when clicking a non-focusable target.
      requestAnimationFrame(() => {
        if (
          button?.getAttribute("aria-expanded") === "false" &&
          button.ownerDocument.activeElement === button
        ) {
          button.blur();
        }
      });
    }
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("pointerup", onPointerUp, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("pointerup", onPointerUp, true);
    };
  }, [open, buttonRef, itemsRef]);
  return null;
}

export function ActionMenu({
  name,
  content,
  listButton,
  alignEnd,
  tabIndex,
  buttonClassName,
  children,
}: {
  name: string;
  content: ReactNode;
  listButton?: boolean;
  alignEnd?: boolean;
  tabIndex?: number;
  buttonClassName?: string;
  children: ReactNode;
}) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const itemsRef = useRef<HTMLDivElement>(null);
  return (
    <Menu>
      {({ open }) => (
        <>
          <MenuPointerDismissal
            open={open}
            buttonRef={buttonRef}
            itemsRef={itemsRef}
          />
          <MenuButton
            ref={buttonRef}
            className={
              buttonClassName ??
              (listButton ? "chat-list-actions" : "person-avatar-button")
            }
            tabIndex={tabIndex}
            aria-label={`Actions for ${name}`}
          >
            {content}
          </MenuButton>
          <MenuItems
            as={ScrollArea}
            ref={itemsRef}
            anchor={alignEnd ? "bottom end" : "bottom start"}
            className={menuPanelClassName}
          >
            {children}
          </MenuItems>
        </>
      )}
    </Menu>
  );
}
