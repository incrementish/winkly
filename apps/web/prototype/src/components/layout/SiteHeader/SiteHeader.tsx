import type { ReactNode } from "react";
import { MessagesSquare, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { useTranslation } from "react-i18next";
import { SiteLinksMenu } from "../SiteLinksMenu/SiteLinksMenu";
import { HeaderControl } from "../HeaderControl/HeaderControl";

export function SiteHeader({
  signedIn,
  sidebarHidden,
  onToggleSidebar,
  onHome,
  onNavigate,
  onSettings,
  titles,
  children,
}: {
  signedIn: boolean;
  sidebarHidden: boolean;
  onToggleSidebar: () => void;
  onHome: () => void;
  onNavigate: (page: "terms" | "privacy") => void;
  onSettings: () => void;
  titles: { terms: string; privacy: string };
  children: ReactNode;
}) {
  const { t } = useTranslation("prototype");
  return (
    <header
      className={`site-header relative z-2 flex flex-none basis-site-header items-center justify-between border-0 border-b border-solid border-border-shell bg-surface-raised px-4 ${signedIn ? "" : "compact-header:px-3"}`}
      role="banner"
      aria-label={t("brandName")}
    >
      <div
        className={`header-group flex items-center gap-inline ${signedIn ? "" : "compact-header:gap-1.5"}`}
      >
        {signedIn && (
          <HeaderControl>
            <button
              type="button"
              aria-label={t(sidebarHidden ? "expandChats" : "collapseChats")}
              aria-controls="chat-sidebar"
              aria-expanded={!sidebarHidden}
              onClick={onToggleSidebar}
            >
              {sidebarHidden ? (
                <PanelLeftOpen size={21} aria-hidden="true" />
              ) : (
                <PanelLeftClose size={21} aria-hidden="true" />
              )}
            </button>
          </HeaderControl>
        )}
        <a
          href="/"
          className={`brand-link flex items-center gap-inline rounded-filter pr-2.5 text-inherit no-underline hover:bg-surface-brand-hover focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-focus-ring focus-visible:outline-offset-2 ${signedIn ? "" : "compact-header:pr-0"}`}
          aria-label={t("home", { name: t("brandName") })}
          onClick={(event) => {
            if (
              event.button !== 0 ||
              event.metaKey ||
              event.ctrlKey ||
              event.shiftKey ||
              event.altKey
            )
              return;
            event.preventDefault();
            onHome();
          }}
        >
          <span className="grid size-10 place-items-center rounded-full border-0 bg-brand-mark text-white">
            <MessagesSquare size={24} aria-hidden="true" />
          </span>
          <span
            className={`brand-name text-base font-bold tracking-brand ${signedIn ? "" : "compact-header:hidden"}`}
          >
            {t("brandName")}
          </span>
        </a>
      </div>
      <div
        className={`header-group flex items-center gap-inline ${signedIn ? "" : "compact-header:gap-1.5"}`}
      >
        {!signedIn && (
          <SiteLinksMenu
            onNavigate={onNavigate}
            titles={titles}
            onSettings={onSettings}
          />
        )}
        {children}
      </div>
    </header>
  );
}
