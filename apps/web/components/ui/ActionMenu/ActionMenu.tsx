import {
  cloneElement,
  useEffect,
  useRef,
  type ReactElement,
  type ReactNode,
  type RefObject,
} from "react";
import { Menu, MenuButton } from "@headlessui/react";
import { useTranslation } from "react-i18next";
import { MenuPanel } from "../MenuPanel/MenuPanel";
import { SidebarAction } from "../../layout/SidebarListItem/SidebarAction";
import { IconButton } from "../IconButton/IconButton";

export function PersonAvatarAction({
  children,
}: {
  children: ReactElement<{ className?: string }>;
}) {
  return cloneElement(children, {
    className: `person-avatar-button grid shrink-0 place-items-center rounded-full border-0 bg-transparent p-0 hover:[&>span]:brightness-115 ${children.props.className ?? ""}`,
  });
}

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
  iconButton,
  children,
}: {
  name: string;
  content: ReactNode;
  listButton?: boolean;
  alignEnd?: boolean;
  tabIndex?: number;
  buttonClassName?: string;
  iconButton?: boolean;
  children: ReactNode;
}) {
  const { t } = useTranslation("prototype");
  const buttonRef = useRef<HTMLButtonElement>(null);
  const itemsRef = useRef<HTMLDivElement>(null);
  return (
    <Menu>
      {({ open }) => {
        const trigger = (
          <MenuButton
            ref={buttonRef}
            className={buttonClassName}
            tabIndex={tabIndex}
            aria-label={t("actionsFor", { name })}
          >
            {content}
          </MenuButton>
        );
        return (
          <>
            <MenuPointerDismissal
              open={open}
              buttonRef={buttonRef}
              itemsRef={itemsRef}
            />
            {iconButton ? (
              <IconButton>{trigger}</IconButton>
            ) : listButton && !buttonClassName ? (
              <SidebarAction>{trigger}</SidebarAction>
            ) : buttonClassName !== undefined ? (
              trigger
            ) : (
              <PersonAvatarAction>{trigger}</PersonAvatarAction>
            )}
            <MenuPanel
              ref={itemsRef}
              anchor={alignEnd ? "bottom end" : "bottom start"}
            >
              {children}
            </MenuPanel>
          </>
        );
      }}
    </Menu>
  );
}
