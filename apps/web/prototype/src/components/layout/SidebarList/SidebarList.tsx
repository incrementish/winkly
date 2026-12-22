import type { KeyboardEvent, ReactNode, Ref } from "react";
import { reveal } from "../../../../../src/gridNavigation";

export function SidebarListEmpty({ children }: { children: ReactNode }) {
  return (
    <p className="empty-list px-3 py-sidebar-empty-inset text-label text-text-empty">
      {children}
    </p>
  );
}

export function SidebarList({
  ref,
  kind,
  label,
  onFocusedChange,
  children,
}: {
  ref?: Ref<HTMLDivElement>;
  kind: "chat" | "member";
  label: string;
  onFocusedChange: (id: string | null) => void;
  children: ReactNode;
}) {
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      !(event.target instanceof HTMLElement) ||
      !event.currentTarget.contains(event.target)
    )
      return;
    const row = event.target.closest<HTMLElement>(".chat-list-item");
    if (!row) return;
    if (event.key === "Tab") {
      if (event.target.matches(".chat-list-actions")) {
        row.querySelector<HTMLElement>(".chat-row")?.focus();
      }
      return;
    }
    if (event.shiftKey) return;
    const rows = Array.from(
      event.currentTarget.querySelectorAll<HTMLElement>(".chat-list-item"),
    ).filter((item) => item.querySelector(".chat-row:not(:disabled)"));
    const index = rows.indexOf(row);
    if (index < 0) return;
    let target: HTMLElement | null | undefined;
    if (event.key === "ArrowRight") {
      target = row.querySelector<HTMLElement>(".chat-list-actions");
    } else if (event.key === "ArrowLeft") {
      target = row.querySelector<HTMLElement>(".chat-row");
    } else if (["ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) {
      const next =
        event.key === "Home"
          ? 0
          : event.key === "End"
            ? rows.length - 1
            : index + (event.key === "ArrowUp" ? -1 : 1);
      target =
        rows[
          Math.max(0, Math.min(next, rows.length - 1))
        ]?.querySelector<HTMLElement>(".chat-row");
    } else {
      return;
    }
    event.preventDefault();
    if (target) {
      target.focus();
      reveal(target);
    }
  }

  return (
    <div
      ref={ref}
      role="group"
      aria-label={label}
      onFocus={(event) => {
        if (!(event.target instanceof HTMLElement)) return;
        const row = event.target.closest<HTMLElement>(".chat-list-item");
        const id =
          kind === "chat" ? row?.dataset.chatId : row?.dataset.memberId;
        if (id) onFocusedChange(id);
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          onFocusedChange(null);
        }
      }}
      onKeyDownCapture={onKeyDown}
    >
      {children}
    </div>
  );
}
