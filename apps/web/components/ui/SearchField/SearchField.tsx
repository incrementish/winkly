import { Search, X } from "lucide-react";
import { useTranslation } from "react-i18next";

export function ClearSearchButton({
  label,
  onClick,
  iconSize = 18,
}: {
  label: string;
  onClick: () => void;
  iconSize?: number;
}) {
  return (
    <button
      type="button"
      className="clear-search grid size-7 shrink-0 place-items-center rounded-full border-0 bg-transparent p-0 text-text-clear-icon hover:bg-surface-active focus-visible:bg-surface-active"
      onClick={onClick}
      aria-label={label}
    >
      <X size={iconSize} aria-hidden="true" />
    </button>
  );
}

export function SearchField({
  label,
  value,
  onChange,
  clearLabel,
  type = "text",
  inset = true,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  clearLabel?: string;
  type?: "text" | "search";
  inset?: boolean;
}) {
  const { t } = useTranslation("prototype");
  return (
    <div
      className={`search search-focus flex h-search-field items-center gap-inline rounded-composer bg-surface-search ps-3 pe-1.5 text-text-search-icon ${inset ? "mx-4" : ""}`}
    >
      <label className="flex min-w-0 flex-1 items-center gap-inline">
        <Search size={18} aria-hidden="true" />
        <span className="sr-only">{label}</span>
        <input
          type={type}
          autoComplete="off"
          className="w-0 flex-1 border-0 bg-transparent text-body! text-text-message outline-none placeholder:text-text-placeholder"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={label}
        />
      </label>
      {value && (
        <ClearSearchButton
          label={clearLabel ?? t("clearSearch")}
          onClick={() => onChange("")}
        />
      )}
    </div>
  );
}
