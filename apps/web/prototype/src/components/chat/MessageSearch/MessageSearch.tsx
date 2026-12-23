import type { Ref } from "react";
import { Search } from "lucide-react";
import { ClearSearchButton } from "../../ui/SearchField/SearchField";
import { IconButton } from "../../ui/IconButton/IconButton";

export function MessageSearch({
  open,
  name,
  value,
  onChange,
  onOpen,
  onClose,
  onDismissEmpty,
  inputRef,
  buttonRef,
}: {
  open: boolean;
  name: string;
  value: string;
  onChange: (value: string) => void;
  onOpen: () => void;
  onClose: () => void;
  onDismissEmpty: () => void;
  inputRef?: Ref<HTMLInputElement>;
  buttonRef?: Ref<HTMLButtonElement>;
}) {
  return open ? (
    <div
      className="message-search flex h-control w-message-search-width min-w-0 items-center gap-inline rounded-filter bg-surface-hover ps-3 pe-1.5 text-text-secondary"
      onPointerDown={(event) => {
        if (
          event.target instanceof Element &&
          !event.target.closest("input, button")
        ) {
          event.preventDefault();
        }
      }}
      onBlur={(event) => {
        if (
          !value.trim() &&
          !event.currentTarget.contains(event.relatedTarget)
        ) {
          onDismissEmpty();
        }
      }}
    >
      <Search size={18} aria-hidden="true" />
      <label className="sr-only" htmlFor="message-search">
        Search in {name}
      </label>
      <input
        id="message-search"
        className="w-0 min-w-0 flex-1 border-0 bg-transparent text-body! text-text-message outline-0 placeholder:text-text-placeholder"
        ref={inputRef}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") onClose();
        }}
        placeholder="Search in chat"
        autoComplete="off"
      />
      <ClearSearchButton
        label="Close message search"
        onClick={onClose}
        iconSize={18}
      />
    </div>
  ) : (
    <IconButton>
      <button
        type="button"
        ref={buttonRef}
        onClick={onOpen}
        aria-label="Search in chat"
        aria-expanded={false}
      >
        <Search size={21} />
      </button>
    </IconButton>
  );
}
