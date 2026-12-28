import { countries } from "country-flag-icons";
import * as flags from "country-flag-icons/react/3x2";

const englishNames = new Intl.DisplayNames(["en"], { type: "region" });
const countryFlags = new Map(Object.entries(flags));
const countryCodes = new Map(
  countries
    .filter((code) => /^[A-Z]{2}$/.test(code) && code !== "EU" && code !== "XA")
    .map((code) => [englishNames.of(code) ?? code, code] as const)
    .filter(([name, code]) => name !== code),
);

export function getCountryCode(value: string) {
  return countryCodes.get(value);
}

export function getCountryFlag(code: string) {
  return countryFlags.get(code);
}

export function getCountryLabel(value: string, locale: string) {
  const code = getCountryCode(value);
  return code
    ? (new Intl.DisplayNames([locale], { type: "region" }).of(code) ?? value)
    : value;
}

export function getCountryOptions(locale: string) {
  const names = new Intl.DisplayNames([locale], { type: "region" });
  return [...countryCodes]
    .map(([value, code]) => ({
      value,
      code,
      label: names.of(code) ?? value,
    }))
    .sort((a, b) => a.label.localeCompare(b.label, locale));
}
