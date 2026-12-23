import { MenuItem } from "@headlessui/react";
import {
  cloneElement,
  type MouseEvent,
  type MouseEventHandler,
  type ReactElement,
  type ReactNode,
} from "react";

function MenuEntry({
  children,
}: {
  children: (close: () => void) => ReactElement<{ className?: string }>;
}) {
  return (
    <MenuItem>
      {({ close }) =>
        cloneElement(children(close), {
          className:
            "flex w-full items-center gap-2.5 rounded-option border-0 bg-transparent px-2.5 py-control-inset text-left text-body! text-text-primary no-underline data-focus:bg-surface-option-selected [&>svg]:shrink-0",
        })
      }
    </MenuItem>
  );
}

export function MenuAction({
  icon,
  children,
  onClick,
  current,
}: {
  icon?: ReactNode;
  children: ReactNode;
  onClick?: MouseEventHandler<HTMLButtonElement>;
  current?: boolean;
}) {
  return (
    <MenuEntry>
      {() => (
        <button
          type="button"
          onClick={onClick}
          aria-current={current || undefined}
        >
          {icon}
          {children}
        </button>
      )}
    </MenuEntry>
  );
}

export function MenuLink({
  href,
  icon,
  children,
  onClick,
}: {
  href: string;
  icon?: ReactNode;
  children: ReactNode;
  onClick: (event: MouseEvent<HTMLAnchorElement>, close: () => void) => void;
}) {
  return (
    <MenuEntry>
      {(close) => (
        <a href={href} onClick={(event) => onClick(event, close)}>
          {icon}
          {children}
        </a>
      )}
    </MenuEntry>
  );
}
