import { MenuItem } from "@headlessui/react";
import {
  cloneElement,
  type ComponentProps,
  type MouseEvent,
  type MouseEventHandler,
  type ReactElement,
  type ReactNode,
} from "react";

function MenuEntry({
  children,
  disabled,
  className,
}: {
  children: (close: () => void) => ReactElement<{ className?: string }>;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <MenuItem disabled={disabled}>
      {({ close }) =>
        cloneElement(children(close), {
          className: `flex w-full items-center gap-2.5 rounded-option border-0 bg-transparent px-2.5 py-control-inset text-left text-body! text-text-primary no-underline data-focus:bg-surface-option-selected data-disabled:opacity-50 [&>svg]:size-4.5 [&>svg]:shrink-0 ${className ?? ""}`,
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
  disabled,
  className,
  ...props
}: {
  icon?: ReactNode;
  children: ReactNode;
  onClick?: MouseEventHandler<HTMLButtonElement>;
  current?: boolean;
} & Omit<ComponentProps<"button">, "children" | "onClick">) {
  return (
    <MenuEntry disabled={disabled} className={className}>
      {() => (
        <button
          {...props}
          type="button"
          disabled={disabled}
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
  ...props
}: {
  href: string;
  icon?: ReactNode;
  children: ReactNode;
  onClick: (event: MouseEvent<HTMLAnchorElement>, close: () => void) => void;
} & Omit<ComponentProps<"a">, "href" | "children" | "onClick">) {
  return (
    <MenuEntry>
      {(close) => (
        <a {...props} href={href} onClick={(event) => onClick(event, close)}>
          {icon}
          {children}
        </a>
      )}
    </MenuEntry>
  );
}
