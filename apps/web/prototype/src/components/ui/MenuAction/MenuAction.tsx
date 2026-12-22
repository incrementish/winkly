import { MenuItem } from "@headlessui/react";
import type { MouseEventHandler, ReactNode } from "react";

export function MenuAction({
  icon,
  children,
  onClick,
}: {
  icon?: ReactNode;
  children: ReactNode;
  onClick?: MouseEventHandler<HTMLButtonElement>;
}) {
  return (
    <MenuItem>
      <button type="button" onClick={onClick}>
        {icon}
        {children}
      </button>
    </MenuItem>
  );
}
