import { cloneElement, type ReactElement } from "react";

export function Sidebar({
  children,
}: {
  children: ReactElement<{ className?: string }>;
}) {
  return cloneElement(children, {
    className: `sidebar flex min-h-0 w-sidebar shrink-0 basis-sidebar flex-col overflow-hidden bg-surface-base ${children.props.className ?? ""}`,
  });
}
