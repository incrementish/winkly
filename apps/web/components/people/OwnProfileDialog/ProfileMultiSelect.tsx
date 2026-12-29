import {
  Combobox,
  ComboboxInput,
  ComboboxOption,
  ComboboxOptions,
  Popover,
  PopoverButton,
  PopoverPanel,
} from "@headlessui/react";
import { Check, ChevronDown } from "lucide-react";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { ScrollArea } from "../../layout/ScrollArea/ScrollArea";

type Option = { value: string; label: string; search: string };

const fold = (value: string) =>
  value.trim().normalize("NFKC").toLocaleLowerCase();

function Options({
  label,
  options,
  value,
  onChange,
  allowCustom,
  keyboardFocus,
  onClose,
}: {
  label: string;
  options: Option[];
  value: string[];
  onChange: (value: string[]) => void;
  allowCustom: boolean;
  keyboardFocus: boolean;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation("prototype");
  const [query, setQuery] = useState("");
  const selected = new Set(value.map(fold));
  const full = value.length >= 10;
  const extra = value
    .filter(
      (item) => !options.some((option) => fold(option.value) === fold(item)),
    )
    .map((item) => ({ value: item, label: item, search: item }));
  const allOptions = [...options, ...extra];
  const matching = allOptions
    .filter((option) =>
      fold(`${option.value} ${option.label} ${option.search}`).includes(
        fold(query),
      ),
    )
    .sort((a, b) => a.label.localeCompare(b.label, i18n.resolvedLanguage));
  const custom = query.trim();
  const offerCustom =
    allowCustom &&
    custom &&
    !allOptions.some(
      (option) =>
        fold(option.value) === fold(custom) ||
        fold(option.label) === fold(custom),
    );
  const visible = offerCustom
    ? [...matching, { value: custom, label: custom, search: custom }]
    : matching;

  return (
    <Combobox
      value={value}
      onChange={onChange}
      by={(a, b) =>
        typeof a === "string" && typeof b === "string" && fold(a) === fold(b)
      }
      multiple
      immediate
    >
      <div className="shrink-0 p-2">
        <ComboboxInput
          className="profile-option-search w-full rounded-lg border border-solid border-surface-active bg-surface-base px-3 py-2 text-white"
          data-keyboard-focus={keyboardFocus}
          aria-label={t("searchProfileOptions", { field: label })}
          placeholder={t("searchProfileOptions", { field: label })}
          autoComplete="off"
          maxLength={40}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDownCapture={(event) => {
            if (event.key === "Tab") event.stopPropagation();
            if (event.key === "Escape") {
              event.preventDefault();
              event.stopPropagation();
              onClose();
            }
          }}
          onKeyDown={(event) => {
            if (
              event.key === "Enter" &&
              !event.currentTarget.getAttribute("aria-activedescendant")
            )
              event.preventDefault();
          }}
        />
      </div>
      <ScrollArea className="scroll-inset min-h-0 max-h-52 overflow-y-auto px-1">
        <ComboboxOptions static modal={false}>
          {visible.map((option) => {
            const checked = selected.has(fold(option.value));
            return (
              <ComboboxOption
                key={option.value}
                value={option.value}
                disabled={full && !checked}
                className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-label data-focus:bg-surface-active data-disabled:cursor-not-allowed data-disabled:opacity-50"
              >
                <span
                  aria-hidden="true"
                  className={`grid size-4 shrink-0 place-items-center rounded-sm border border-solid ${checked ? "border-focus-ring bg-focus-ring text-white" : "border-surface-active bg-surface-base"}`}
                >
                  {checked && <Check size={12} />}
                </span>
                <span className="min-w-0 wrap-anywhere">
                  {offerCustom && option.value === custom
                    ? t("addCustomItem", { item: custom })
                    : option.label}
                </span>
              </ComboboxOption>
            );
          })}
        </ComboboxOptions>
        {!visible.length && (
          <p className="px-3 py-2 text-label text-text-muted" role="status">
            {t("members.noOptions")}
          </p>
        )}
      </ScrollArea>
      <div className="flex shrink-0 items-center justify-between gap-2 p-2">
        <span className="text-caption text-text-muted" role="status">
          {full
            ? t("members.itemLimit")
            : t("profileSelectionCount", { count: value.length })}
        </span>
        <PopoverButton className="shrink-0 rounded-lg border-0 bg-surface-tab px-3 py-1.5 text-label text-white hover:bg-surface-hover">
          {t("done")}
        </PopoverButton>
      </div>
    </Combobox>
  );
}

export function ProfileMultiSelect({
  label,
  options,
  value,
  onChange,
  allowCustom = false,
}: {
  label: string;
  options: Option[];
  value: string[];
  onChange: (value: string[]) => void;
  allowCustom?: boolean;
}) {
  const { t } = useTranslation("prototype");
  const labelId = useId();
  const selectedId = useId();
  const [keyboardFocus, setKeyboardFocus] = useState(false);
  return (
    <div
      className="grid gap-2"
      onPointerDownCapture={() => setKeyboardFocus(false)}
      onKeyDownCapture={(event) => {
        if (
          event.key === "Tab" ||
          ((event.key === "Enter" || event.key === " ") &&
            event.target instanceof HTMLButtonElement)
        )
          setKeyboardFocus(true);
      }}
    >
      <span id={labelId} className="text-caption font-bold text-text-muted">
        {label}
      </span>
      <Popover>
        <PopoverButton
          aria-labelledby={`${labelId} ${selectedId}`}
          className="flex min-h-11 w-full items-center gap-2 rounded-lg border border-solid border-surface-active bg-surface-base px-3 py-2 text-left text-white"
        >
          <span
            id={selectedId}
            className="flex min-w-0 flex-1 flex-wrap gap-1.5"
          >
            {value.length ? (
              value.map((item, index) => (
                <span
                  key={`${item}:${index}`}
                  className="max-w-full rounded-full bg-surface-tab-selected px-2.5 py-1 text-label wrap-anywhere"
                >
                  {options.find((option) => fold(option.value) === fold(item))
                    ?.label ?? item}
                </span>
              ))
            ) : (
              <span className="text-text-muted">{t("selectProfileItems")}</span>
            )}
          </span>
          <ChevronDown
            className="size-4 shrink-0 text-text-muted"
            aria-hidden="true"
          />
        </PopoverButton>
        <PopoverPanel
          anchor="bottom start"
          focus
          className="z-30 flex max-h-floating-panel-height w-(--button-width) min-w-[min(18rem,calc(100vw-16px))] max-w-[calc(100vw-16px)] flex-col rounded-lg border border-solid border-border-default bg-surface-canvas shadow-xl [--anchor-gap:4px] [--anchor-padding:8px]"
        >
          {({ close }) => (
            <Options
              label={label}
              options={options}
              value={value}
              onChange={onChange}
              allowCustom={allowCustom}
              keyboardFocus={keyboardFocus}
              onClose={close}
            />
          )}
        </PopoverPanel>
      </Popover>
    </div>
  );
}
