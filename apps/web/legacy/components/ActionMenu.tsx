import { Menu, MenuButton } from "@headlessui/react";
import { Ellipsis } from "lucide-react";
import type { ComponentProps, ReactNode, Ref } from "react";

import { ReturnFocus, useSharedRef } from "./ReturnFocus";
import { SidebarAction } from "../../prototype/src/components/layout/SidebarListItem/SidebarAction";
import { MenuPanel } from "../../prototype/src/components/ui/MenuPanel/MenuPanel";
import { MenuAction } from "../../prototype/src/components/ui/MenuAction/MenuAction";

export function ActionMenu({
  label,
  title,
  tabIndex,
  buttonRef,
  triggerClassName = "grid size-9 shrink-0 place-items-center rounded text-neutral-400 outline-none hover:bg-neutral-800 hover:text-neutral-100 data-focus:outline-2 data-focus:outline-indigo-400 data-open:bg-neutral-800",
  width,
  listButton = false,
  children,
}: {
  label: string;
  title?: string;
  tabIndex?: number;
  buttonRef?: Ref<HTMLButtonElement>;
  triggerClassName?: string;
  width?: number;
  listButton?: boolean;
  children: ReactNode;
}) {
  const [button, setButton] = useSharedRef<HTMLButtonElement>(buttonRef);
  const trigger = (
    <MenuButton
      ref={setButton}
      aria-label={label}
      title={title}
      tabIndex={tabIndex}
      className={listButton ? undefined : triggerClassName}
    >
      <Ellipsis
        aria-hidden="true"
        className={listButton ? "size-5" : "size-4"}
      />
    </MenuButton>
  );
  return (
    <Menu>
      {listButton ? <SidebarAction>{trigger}</SidebarAction> : trigger}
      <MenuPanel
        modal={false}
        anchor="bottom end"
        style={width === undefined ? undefined : { width }}
      >
        <ReturnFocus to={button} />
        {children}
      </MenuPanel>
    </Menu>
  );
}

export function ActionMenuItem({
  disabled,
  className,
  type = "button",
  children,
  ...props
}: ComponentProps<"button">) {
  return (
    <MenuAction
      {...props}
      type={type}
      disabled={disabled}
      className={className}
    >
      {children}
    </MenuAction>
  );
}
