import i18n from "i18next";
import ICU from "i18next-icu";
import { initReactI18next } from "react-i18next";

import da from "./locales/da.json";
import de from "./locales/de.json";
import en from "./locales/en.json";
import prototypeDa from "./locales/shared/da.json";
import prototypeDe from "./locales/shared/de.json";
import prototypeEn from "./locales/shared/en.json";

export const LANGUAGES = [
  { code: "en", label: "English" },
  { code: "da", label: "Dansk" },
  { code: "de", label: "Deutsch" },
] as const;

const STORAGE_KEY = "chatter.language";

function initialLanguage(): string {
  const supported = LANGUAGES.map((language) => language.code) as string[];
  const stored = localStorage.getItem(STORAGE_KEY);

  if (stored && supported.includes(stored)) return stored;

  const browser = navigator.language.slice(0, 2).toLowerCase();
  return supported.includes(browser) ? browser : "en";
}

export function setLanguage(code: string): void {
  localStorage.setItem(STORAGE_KEY, code);
  void i18n.changeLanguage(code);
}

// Messages are ICU MessageFormat: `{name}` for a value, and `{count, plural, one {...} other {...}}` where the wording
// depends on a number, so that a message is one string in each language, not one per form.
void i18n
  .use(ICU)
  .use(initReactI18next)
  .init({
    resources: {
      en: { translation: en, prototype: prototypeEn },
      da: { translation: da, prototype: prototypeDa },
      de: { translation: de, prototype: prototypeDe },
    },
    lng: initialLanguage(),
    fallbackLng: "en",
    interpolation: { escapeValue: false },
  });

i18n.on("languageChanged", (code) => {
  document.documentElement.lang = code;
});
document.documentElement.lang = i18n.language;

export default i18n;
