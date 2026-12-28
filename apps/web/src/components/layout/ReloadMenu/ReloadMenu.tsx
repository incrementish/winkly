import { Menu, Popover } from "@headlessui/react";
import { useEffect, useRef, type ReactNode, type RefObject } from "react";

import {
  useReloadUiContext,
  type ReloadMenu as MenuName,
} from "../../../reloadUi";

function MenuPointerDismissal({
  open,
  root,
}: {
  open: boolean;
  root: RefObject<HTMLDivElement | null>;
}) {
  const outsidePointer = useRef(false);
  useEffect(() => {
    const button = root.current?.querySelector<HTMLButtonElement>(
      'button[aria-haspopup="menu"]',
    );
    if (!button) return;
    const document = button.ownerDocument;
    if (!open) {
      if (outsidePointer.current) {
        // Headless UI restores focus after dispatching the close.
        queueMicrotask(() => {
          if (
            button.isConnected &&
            document.activeElement === button &&
            button.getAttribute("aria-expanded") === "false"
          )
            button.blur();
        });
      }
      outsidePointer.current = false;
      return;
    }
    const pointer = (event: PointerEvent) => {
      const target = event.target;
      const id = button.getAttribute("aria-controls");
      const panel = id ? document.getElementById(id) : null;
      outsidePointer.current =
        target instanceof Node &&
        !button.contains(target) &&
        !panel?.contains(target);
    };
    const keyboard = () => {
      outsidePointer.current = false;
    };
    document.addEventListener("pointerdown", pointer, true);
    document.addEventListener("keydown", keyboard, true);
    return () => {
      document.removeEventListener("pointerdown", pointer, true);
      document.removeEventListener("keydown", keyboard, true);
    };
  }, [open, root]);
  return null;
}

function MenuState({
  name,
  open,
  close,
  root,
  button,
  children,
}: {
  name: MenuName;
  open: boolean;
  close: () => void;
  root: RefObject<HTMLDivElement | null>;
  button?: RefObject<HTMLButtonElement | null>;
  children: ReactNode;
}) {
  const ui = useReloadUiContext();
  const restored = useRef(false);
  const previous = useRef(open);

  useEffect(() => {
    if (!ui?.ready) return;
    if (root.current?.closest("[hidden], [inert]")) return;
    const wanted = ui.menu === name && !ui.dialog;
    if (!restored.current) {
      restored.current = true;
      if (wanted && !open) {
        (
          button?.current ??
          root.current?.querySelector<HTMLButtonElement>(
            "button[aria-expanded]",
          )
        )?.click();
        return;
      }
    }
    if (open !== previous.current) {
      previous.current = open;
      if (open) ui.setMenu(name);
      else ui.closeMenu(name);
    } else if (open && !wanted) {
      previous.current = false;
      close();
    }
  }, [ui, name, open, close, root, button]);

  return children;
}

export function ReloadMenu({
  name,
  children,
}: {
  name: MenuName;
  children: ReactNode | ((state: { open: boolean }) => ReactNode);
}) {
  const root = useRef<HTMLDivElement>(null);
  return (
    <Menu as="div" className="contents" ref={root}>
      {({ open, close }) => (
        <MenuState name={name} open={open} close={close} root={root}>
          <MenuPointerDismissal open={open} root={root} />
          {typeof children === "function" ? children({ open }) : children}
        </MenuState>
      )}
    </Menu>
  );
}

export function ReloadPopover({
  name,
  className,
  button,
  children,
}: {
  name: MenuName;
  className?: string;
  button?: RefObject<HTMLButtonElement | null>;
  children:
    ReactNode | ((state: { open: boolean; close: () => void }) => ReactNode);
}) {
  const root = useRef<HTMLDivElement>(null);
  return (
    <Popover className={className} ref={root}>
      {({ open, close }) => (
        <MenuState
          name={name}
          open={open}
          close={close}
          root={root}
          button={button}
        >
          {typeof children === "function"
            ? children({ open, close })
            : children}
        </MenuState>
      )}
    </Popover>
  );
}
