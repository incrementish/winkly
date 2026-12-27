import { createInstance } from "i18next";
import ICU from "i18next-icu";
import { initReactI18next } from "react-i18next";
import prototypeEn from "./locales/en.json";
import prototypeDa from "./locales/da.json";
import legacyEn from "../../legacy/locales/en.json";
import legacyDa from "../../legacy/locales/da.json";

export const LANGUAGES = [
  { code: "en", labelKey: "languageEnglish" },
  { code: "da", labelKey: "languageDanish" },
] as const;

const storageKey = "chatter.language";
const stored = localStorage.getItem(storageKey);
const browser = navigator.language.slice(0, 2).toLowerCase();
const language =
  LANGUAGES.find(({ code }) => code === stored)?.code ??
  LANGUAGES.find(({ code }) => code === browser)?.code ??
  "en";

export const i18n = createInstance();
void i18n
  .use(ICU)
  .use(initReactI18next)
  .init({
    resources: {
      en: {
        prototype: prototypeEn,
        media: {
          about: legacyEn.about,
          avatar: legacyEn.avatar,
          gif: legacyEn.gif,
          youtube: legacyEn.youtube,
          picker: legacyEn.picker,
          members: legacyEn.members,
          peopleFilter: legacyEn.peopleFilter,
          report: legacyEn.report,
          errors: legacyEn.errors,
          settings: legacyEn.settings,
          notifications: legacyEn.notifications,
          room: legacyEn.room,
        },
      },
      da: {
        prototype: prototypeDa,
        media: {
          about: legacyDa.about,
          avatar: legacyDa.avatar,
          gif: legacyDa.gif,
          youtube: legacyDa.youtube,
          picker: legacyDa.picker,
          members: legacyDa.members,
          peopleFilter: legacyDa.peopleFilter,
          report: legacyDa.report,
          errors: legacyDa.errors,
          settings: legacyDa.settings,
          notifications: legacyDa.notifications,
          room: legacyDa.room,
        },
      },
    },
    defaultNS: "prototype",
    fallbackNS: "media",
    lng: language,
    fallbackLng: "en",
    interpolation: { escapeValue: false },
  });

i18n.on("languageChanged", (code) => {
  document.documentElement.lang = code;
});
document.documentElement.lang = i18n.language;

export function setLanguage(code: (typeof LANGUAGES)[number]["code"]) {
  localStorage.setItem(storageKey, code);
  void i18n.changeLanguage(code);
}
