import { getProfileListOptions } from "../../src/components/people/ProfileListField/ProfileListField";
import languageNames from "./locales/languageNames.json";

const namesByCode = new Map(Object.entries(languageNames));

export function getLanguageOptions(locale: string) {
  return getProfileListOptions("languages", locale, (key) => key).map(
    (option) => {
      const code = option.search.trim().split(/\s+/)[0];
      if (!code) throw new Error("Missing language code");
      const names = namesByCode.get(code);
      if (!names) throw new Error(`Missing language names for ${code}`);
      const [english, danish] = names;
      if (!english || !danish)
        throw new Error(`Missing language names for ${code}`);
      const label = locale.toLowerCase().startsWith("da") ? danish : english;
      return {
        ...option,
        english,
        label: label.charAt(0).toLocaleUpperCase(locale) + label.slice(1),
        search: `${option.search} ${english} ${danish}`,
      };
    },
  );
}

export function findLanguageOption(
  options: ReturnType<typeof getLanguageOptions>,
  value: string,
) {
  const key = value.trim().toLocaleLowerCase();
  const english = namesByCode.get(key)?.[0]?.toLocaleLowerCase();
  return options.find(
    (option) =>
      option.value.toLocaleLowerCase() === key ||
      option.english.toLocaleLowerCase() === key ||
      (english !== undefined && option.english.toLocaleLowerCase() === english),
  );
}
