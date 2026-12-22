import { cloneElement, type ReactElement } from "react";

export function SidebarAction({
  children,
}: {
  children: ReactElement<{ className?: string }>;
}) {
  return cloneElement(children, {
    className: `chat-list-actions pointer-events-none absolute top-1/2 right-3 grid size-9 -translate-y-1/2 place-items-center rounded-full border-0 bg-surface-selected p-0 text-white opacity-0 shadow-sidebar-action hover:bg-surface-dismiss-hover data-open:pointer-events-auto data-open:bg-surface-dismiss-hover data-open:opacity-100 group-hover/sidebar-row:pointer-events-auto group-hover/sidebar-row:opacity-100 group-has-[:focus-visible]/sidebar-row:pointer-events-auto group-has-[:focus-visible]/sidebar-row:opacity-100 touch-or-chat:pointer-events-auto touch-or-chat:opacity-100 ${children.props.className ?? ""}`,
  });
}
