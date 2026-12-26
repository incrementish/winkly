import { useState, type KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";
import { neighbour, reveal } from "../../../../../legacy/gridNavigation";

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
  const labels: Record<ChatFilter, string> = {
    All: t("all"),
    Unread: t("unread"),
    Rooms: t("rooms"),
    People: t("people"),
    Favorites: t("favorites"),
    "Blocked & reported": t("blockedReported"),
  };

  return (
    <FilterTabs
      value={value}
      onChange={onChange}
      label={t("filterChats")}
      options={filters.map((item) => ({ value: item, label: labels[item] }))}
    />
  );
}

export function FilterTabs<T extends string>({
  value,
  onChange,
  label,
  options,
  inset = true,
  toolbar = true,
}: {
  value: T;
  onChange: (value: T) => void;
  label: string;
  options: { value: T; label: string }[];
  inset?: boolean;
  toolbar?: boolean;
}) {
  const [focusedFilter, setFocusedFilter] = useState<T | null>(null);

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
      className={`filters flex flex-wrap gap-inline-tight ${inset ? "px-4 pt-4 pb-3" : ""}`}
      role={toolbar ? "toolbar" : "group"}
      aria-label={label}
      onKeyDown={toolbar ? onFilterKey : undefined}
    >
      {options.map((item) => (
        <button
          type="button"
          key={item.value}
          className={`rounded-filter border-0 px-inline-loose py-2 text-label! font-filter! ${
            value === item.value
              ? "active bg-surface-tab-selected text-text-tab-selected"
              : "bg-transparent text-text-secondary hover:bg-surface-tab"
          }`}
          aria-pressed={value === item.value}
          tabIndex={
            toolbar
              ? item.value === (focusedFilter ?? value)
                ? 0
                : -1
              : undefined
          }
          onFocus={() => setFocusedFilter(item.value)}
          onClick={() => onChange(item.value)}
        >
          {item.label}
        </button>
      ))}
    </nav>
  );
}
