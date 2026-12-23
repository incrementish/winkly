import { Menu, MenuButton } from "@headlessui/react";
import { Check, Globe } from "lucide-react";
import { useTranslation } from "react-i18next";
import { LANGUAGES, setLanguage } from "../../../i18n";
import { MenuAction } from "../../ui/MenuAction/MenuAction";
import { MenuPanel } from "../../ui/MenuPanel/MenuPanel";
import { HeaderControl } from "../HeaderControl/HeaderControl";

export function LanguageMenu() {
  const { t, i18n } = useTranslation("prototype");
  return (
    <Menu>
      <HeaderControl>
        <MenuButton aria-label={t("language")}>
          <Globe size={21} aria-hidden="true" />
        </MenuButton>
      </HeaderControl>
      <MenuPanel anchor="bottom end">
        {LANGUAGES.map(({ code, labelKey }) => (
          <MenuAction
            key={code}
            current={i18n.resolvedLanguage === code}
            icon={
              i18n.resolvedLanguage === code ? (
                <Check size={18} aria-hidden="true" />
              ) : (
                <span className="size-section-inset shrink-0" />
              )
            }
            onClick={() => setLanguage(code)}
          >
            {t(labelKey)}
          </MenuAction>
        ))}
      </MenuPanel>
    </Menu>
  );
}
