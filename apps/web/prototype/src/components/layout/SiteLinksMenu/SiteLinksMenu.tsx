import { Menu, MenuButton } from "@headlessui/react";
import { FileText, Settings, ShieldCheck } from "lucide-react";
import { useTranslation } from "react-i18next";
import { MenuAction, MenuLink } from "../../ui/MenuAction/MenuAction";
import { MenuPanel } from "../../ui/MenuPanel/MenuPanel";
import { HeaderControl } from "../HeaderControl/HeaderControl";

type SiteLinksProps = {
  onNavigate: (page: "terms" | "privacy") => void;
  titles: { terms: string; privacy: string };
};

export function SiteLinkItems({ onNavigate, titles }: SiteLinksProps) {
  return (
    <>
      {(
        [
          { page: "terms", Icon: FileText },
          { page: "privacy", Icon: ShieldCheck },
        ] as const
      ).map(({ page, Icon }) => (
        <MenuLink
          key={page}
          href={`/${page}`}
          icon={<Icon size={18} aria-hidden="true" />}
          onClick={(event, close) => {
            if (
              event.button !== 0 ||
              event.metaKey ||
              event.ctrlKey ||
              event.shiftKey ||
              event.altKey
            ) {
              return;
            }
            event.preventDefault();
            close();
            onNavigate(page);
          }}
        >
          {titles[page]}
        </MenuLink>
      ))}
    </>
  );
}

export function SiteLinksMenu({
  onNavigate,
  titles,
  onSettings,
}: SiteLinksProps & { onSettings: () => void }) {
  const { t } = useTranslation("prototype");
  return (
    <Menu>
      <HeaderControl>
        <MenuButton aria-label={t("siteLinks")}>
          <svg
            width="21"
            height="21"
            viewBox="0 0 24 24"
            fill="currentColor"
            aria-hidden="true"
          >
            {[5, 12, 19].flatMap((cx) =>
              [5, 12, 19].map((cy) => (
                <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="2.3" />
              )),
            )}
          </svg>
        </MenuButton>
      </HeaderControl>
      <MenuPanel anchor="bottom end">
        <MenuAction
          icon={<Settings size={18} aria-hidden="true" />}
          onClick={onSettings}
        >
          {t("settings")}
        </MenuAction>
        <SiteLinkItems onNavigate={onNavigate} titles={titles} />
      </MenuPanel>
    </Menu>
  );
}
