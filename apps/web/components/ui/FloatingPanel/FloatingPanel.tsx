import { cloneElement, type ReactElement } from "react";

export function FloatingPanel({
  children,
}: {
  children: ReactElement<{ className?: string }>;
}) {
  return cloneElement(children, {
    className: `dropdown-panel anchored-panel z-10 max-h-floating-panel-height max-w-floating-panel-width outline-none ${children.props.className ?? ""}`,
  });
}
