import { cloneElement, type ReactElement } from "react";

export function IconButton({
  children,
}: {
  children: ReactElement<{ className?: string }>;
}) {
  return cloneElement(children, {
    className: `icon-button grid size-control place-items-center rounded-full border-0 bg-transparent p-0 text-accent hover:bg-dialog-control-hover ${children.props.className ?? ""}`,
  });
}
