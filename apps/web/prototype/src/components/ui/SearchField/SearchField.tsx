import { Search, X } from "lucide-react";

export function ClearSearchButton({
  label,
  onClick,
  iconSize = 15,
}: {
  label: string;
  onClick: () => void;
  iconSize?: number;
}) {
  return (
    <button
      type="button"
      className="clear-search grid place-items-center border-0 bg-transparent p-0.5 text-[#d3d3d5]"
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
  return (
    <label className="search mx-4 flex h-[39px] items-center gap-[9px] rounded-[22px] bg-[#45474a] px-3 text-[#b6b7bb]">
      <Search size={18} aria-hidden="true" />
      <span className="sr-only">{label}</span>
      <input
        className="w-0 flex-1 border-0 bg-transparent text-[14px]! text-[#f6f6f7] outline-0 placeholder:text-[#babbbf]"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={label}
      />
      {value && (
        <ClearSearchButton label="Clear search" onClick={() => onChange("")} />
      )}
    </label>
  );
}
