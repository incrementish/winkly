import { cloneElement, type ReactElement } from "react";

export function Conversation({
  children,
}: {
  children: ReactElement<{ className?: string }>;
}) {
  return cloneElement(children, {
    className: `conversation relative m-2.5 flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-event bg-surface-raised ${children.props.className ?? ""}`,
  });
}
