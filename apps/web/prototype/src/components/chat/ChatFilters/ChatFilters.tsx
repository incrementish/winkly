import { useState, type KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";
import { neighbour, reveal } from "../../../../../src/gridNavigation";

export type ChatFilter =
  "All" | "Unread" | "Rooms" | "People" | "Favorites" | "Blocked & reported";

const filters: ChatFilter[] = [
  "All",
  "Unread",
  "Rooms",
  "People",
  "Favorites",
  "Blocked & reported",
];

export function ChatFilters({
  value,
  onChange,
}: {
  value: ChatFilter;
  onChange: (value: ChatFilter) => void;
}) {
  const { t } = useTranslation("prototype");
  const [focusedFilter, setFocusedFilter] = useState<ChatFilter | null>(null);
  const labels: Record<ChatFilter, string> = {
    All: t("all"),
    Unread: t("unread"),
    Rooms: t("rooms"),
    People: t("people"),
    Favorites: t("favorites"),
    "Blocked & reported": t("blockedReported"),
  };

  function onFilterKey(event: KeyboardEvent<HTMLElement>) {
    if (
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      !(event.target instanceof HTMLButtonElement) ||
      ![
        "ArrowLeft",
        "ArrowRight",
        "ArrowUp",
        "ArrowDown",
        "Home",
        "End",
      ].includes(event.key)
    )
      return;
    event.preventDefault();
    const items = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>("button"),
    );
    const target = neighbour(items, event.target, event.key);
    if (target) {
      target.focus();
      reveal(target);
    }
  }

  return (
    <nav
      className="filters flex flex-wrap gap-inline-tight px-4 pt-4 pb-3"
      role="toolbar"
      aria-label={t("filterChats")}
      onKeyDown={onFilterKey}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setFocusedFilter(null);
        }
      }}
    >
      {filters.map((item) => (
        <button
          type="button"
          key={item}
          className={`rounded-filter border-0 px-inline-loose py-2 text-label! font-filter! ${
            value === item
              ? "active bg-surface-tab-selected text-text-tab-selected"
              : "bg-transparent text-text-secondary hover:bg-surface-tab"
          }`}
          aria-pressed={value === item}
          tabIndex={item === (focusedFilter ?? value) ? 0 : -1}
          onFocus={() => setFocusedFilter(item)}
          onClick={() => onChange(item)}
        >
          {labels[item]}
        </button>
      ))}
    </nav>
  );
}
