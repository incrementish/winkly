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
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const { t } = useTranslation("prototype");
  return (
    <label className="search mx-4 flex h-search-field items-center gap-inline rounded-composer bg-surface-search ps-3 pe-1.5 text-text-search-icon">
      <Search size={18} aria-hidden="true" />
      <span className="sr-only">{label}</span>
      <input
        className="w-0 flex-1 border-0 bg-transparent text-body! text-text-message outline-0 placeholder:text-text-placeholder"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={label}
      />
      {value && (
        <ClearSearchButton
          label={t("clearSearch")}
          onClick={() => onChange("")}
        />
      )}
    </label>
  );
}
