import { Menu, MenuButton, MenuItem, MenuItems } from "@headlessui/react";
import { Ellipsis } from "lucide-react";
import type { ComponentProps, ReactNode, Ref } from "react";

import { MENU_ITEM, MENU_SURFACE } from "./dropdown";
import { ReturnFocus, useSharedRef } from "./ReturnFocus";

export function ActionMenu({
  label,
  title,
  tabIndex,
  buttonRef,
  triggerClassName = "grid size-9 shrink-0 place-items-center rounded text-neutral-400 outline-none hover:bg-neutral-800 hover:text-neutral-100 data-focus:outline-2 data-focus:outline-indigo-400 data-open:bg-neutral-800",
  width,
  children,
}: {
  label: string;
  title?: string;
  tabIndex?: number;
  buttonRef?: Ref<HTMLButtonElement>;
  triggerClassName?: string;
  width?: number;
  children: ReactNode;
}) {
  const [button, setButton] = useSharedRef<HTMLButtonElement>(buttonRef);
  return (
    <Menu>
      <MenuButton
        ref={setButton}
        aria-label={label}
        title={title}
        tabIndex={tabIndex}
        className={triggerClassName}
      >
        <Ellipsis aria-hidden="true" className="size-4" />
      </MenuButton>
      <MenuItems
        modal={false}
        anchor={{ to: "bottom end", gap: 3, padding: 8 }}
        style={width === undefined ? undefined : { width }}
        className={`z-50 w-48 max-w-[calc(100vw-1rem)] ${MENU_SURFACE}`}
      >
        <ReturnFocus to={button} />
        {children}
      </MenuItems>
    </Menu>
  );
}

export function ActionMenuItem({
  disabled,
  className,
  type = "button",
  ...props
}: ComponentProps<"button">) {
  return (
    <MenuItem disabled={disabled}>
      <button
        {...props}
        type={type}
        className={`${MENU_ITEM} gap-2 px-3 py-2${className ? ` ${className}` : ""}`}
      />
    </MenuItem>
  );
}
