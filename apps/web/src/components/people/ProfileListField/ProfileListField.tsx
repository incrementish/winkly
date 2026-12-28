import {
  Combobox,
  ComboboxButton,
  ComboboxInput,
  ComboboxOption,
  ComboboxOptions,
} from "@headlessui/react";
import { ChevronDown, X } from "lucide-react";
import { useId, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

const LANGUAGE_CODES = (
  "aa ab ae af ak am an ar as av ay az ba be bg bh bi bm bn bo br bs ca ce ch co cr cs cu cv cy " +
  "da de dv dz ee el en eo es et eu fa ff fi fj fo fr fy ga gd gl gn gu gv ha he hi ho hr ht hu hy hz " +
  "ia id ie ig ii ik io is it iu ja jv ka kg ki kj kk kl km kn ko kr ks ku kv kw ky la lb lg li ln lo lt lu lv " +
  "mg mh mi mk ml mn mr ms mt my na nb nd ne ng nl nn no nr nv ny oc oj om or os pa pi pl ps pt qu " +
  "rm rn ro ru rw sa sc sd se sg si sk sl sm sn so sq sr ss st su sv sw ta te tg th ti tk tl tn to tr ts tt tw ty " +
  "ug uk ur uz ve vi vo wa wo xh yi yo za zh zu"
).split(" ");
const INTERESTS = [
  "music",
  "gaming",
  "anime",
  "movies",
  "reading",
  "travel",
  "cooking",
  "baking",
  "hiking",
  "fitness",
  "sports",
  "art",
  "photography",
  "technology",
  "coding",
  "animals",
  "gardening",
  "dancing",
  "boardGames",
  "languages",
] as const;
const fold = (value: string) =>
  value.trim().normalize("NFKC").toLocaleLowerCase();
const englishNames = new Intl.DisplayNames(["en"], { type: "language" });
const LANGUAGES = new Map<
  string,
  { code: string; value: string; search: string }
>();
for (const code of LANGUAGE_CODES) {
  const value = englishNames.of(code) ?? code;
  const native =
    new Intl.DisplayNames([code], { type: "language" }).of(code) ?? code;
  const previous = LANGUAGES.get(value);
  LANGUAGES.set(value, {
    code: previous?.code ?? code,
    value,
    search: `${previous?.search ?? ""} ${code} ${native}`,
  });
}

export function getProfileListOptions(
  field: "interests" | "languages",
  locale: string,
  translate: (key: string) => string,
) {
  const names = new Intl.DisplayNames([locale], { type: "language" });
  return field === "languages"
    ? [...LANGUAGES.values()].map(({ code, value, search }) => ({
        value,
        label: names.of(code) ?? value,
        search,
      }))
    : INTERESTS.map((interest) => ({
        value: translate(`members.interestOptions.${interest}`),
        label: translate(`members.interestOptions.${interest}`),
        search: interest,
      }));
}

export function ProfileListField({
  field,
  value,
  onChange,
  disabled,
}: {
  field: "interests" | "languages";
  value: string[];
  onChange: (value: string[]) => void;
  disabled: boolean;
}) {
  const { t, i18n } = useTranslation();
  const id = useId();
  const [query, setQuery] = useState("");
  const locale = i18n.resolvedLanguage ?? "en";
  const options = useMemo(
    () => getProfileListOptions(field, locale, (key) => t(key)),
    [field, locale, t],
  );
  const labelFor = (item: string) =>
    options.find((option) => fold(option.value) === fold(item))?.label ?? item;
  const selected = new Set(value.map(fold));
  const available = options
    .filter(
      (option) =>
        !selected.has(fold(option.value)) &&
        fold(`${option.value} ${option.label} ${option.search}`).includes(
          fold(query),
        ),
    )
    .sort((a, b) => a.label.localeCompare(b.label, i18n.resolvedLanguage));
  const custom =
    field === "interests" &&
    query.trim() &&
    !selected.has(fold(query)) &&
    !options.some((option) => fold(option.value) === fold(query))
      ? query.trim()
      : null;
  const full = value.length >= 10;

  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block text-sm">
        {t(`members.${field}`)}
      </label>
      {value.length > 0 && (
        <ul
          className="flex flex-wrap gap-2"
          aria-label={t("members.selectedItems", {
            field: t(`members.${field}`),
          })}
        >
          {value.map((item, index) => (
            <li
              key={`${item}:${index}`}
              className="inline-flex max-w-full items-center gap-1 rounded-full bg-indigo-500/10 py-1 pl-3 pr-1 text-sm text-indigo-200"
            >
              <span className="min-w-0 wrap-anywhere">{labelFor(item)}</span>
              <button
                type="button"
                disabled={disabled}
                aria-label={t("members.removeItem", { item: labelFor(item) })}
                className="shrink-0 rounded-full p-1 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-indigo-400 disabled:opacity-50"
                onClick={() =>
                  onChange(value.filter((_, position) => position !== index))
                }
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <Combobox
        multiple
        immediate
        value={value}
        disabled={disabled || full}
        onClose={() => setQuery("")}
        onChange={(next) => {
          const unique = next.filter(
            (item, index) =>
              next.findIndex((other) => fold(other) === fold(item)) === index,
          );
          if (unique.length > 10) return;
          onChange(unique);
          setQuery("");
        }}
      >
        <div className="relative">
          <div className="relative">
            <ComboboxInput
              id={id}
              className="control-field w-full pr-10"
              aria-describedby={`${id}-help`}
              autoComplete="off"
              maxLength={40}
              placeholder={t(
                field === "languages"
                  ? "members.searchLanguages"
                  : "members.searchInterests",
              )}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            <ComboboxButton
              className="absolute inset-y-0 right-0 px-3 text-neutral-400 disabled:opacity-50"
              aria-label={t("members.showOptions", {
                field: t(`members.${field}`),
              })}
            >
              <ChevronDown className="size-4" aria-hidden="true" />
            </ComboboxButton>
          </div>
          <ComboboxOptions
            modal={false}
            aria-label={t(`members.${field}`)}
            className="absolute z-20 mt-1 max-h-52 w-full overflow-y-auto rounded border border-neutral-700 bg-neutral-900 p-1 shadow-xl empty:invisible"
          >
            {available.map((option) => (
              <ComboboxOption
                key={option.value}
                value={option.value}
                className="flex cursor-pointer items-center justify-between gap-2 rounded px-3 py-2 text-sm data-focus:bg-indigo-500/20"
              >
                <span>{option.label}</span>
              </ComboboxOption>
            ))}
            {custom && (
              <ComboboxOption
                value={custom}
                className="cursor-pointer rounded px-3 py-2 text-sm text-indigo-200 data-focus:bg-indigo-500/20"
              >
                {t("members.addItem", { item: custom })}
              </ComboboxOption>
            )}
            {!available.length && !custom && (
              <p className="px-3 py-2 text-sm text-neutral-400" role="status">
                {t("members.noOptions")}
              </p>
            )}
          </ComboboxOptions>
        </div>
      </Combobox>
      <p id={`${id}-help`} className="text-xs text-neutral-400" role="status">
        {full
          ? t("members.itemLimit")
          : t("members.pickHelp", { count: value.length })}
      </p>
    </div>
  );
}
