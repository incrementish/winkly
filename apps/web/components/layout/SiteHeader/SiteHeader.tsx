import type { ReactNode, Ref } from "react";
import {
  MessagesSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { HeaderControl } from "../HeaderControl/HeaderControl";

export function BrandMark({
  name,
  compact = false,
}: {
  name: string;
  compact?: boolean;
}) {
  return (
    <>
      <span className="grid size-10 place-items-center rounded-full border-0 bg-brand-mark text-white">
        <MessagesSquare size={24} aria-hidden="true" />
      </span>
      <span
        className={`brand-name font-site-brand text-base font-bold tracking-brand ${compact ? "compact-header:hidden" : ""}`}
      >
        {name}
      </span>
    </>
  );
}

export function SiteHeaderBrand({
  onHome,
  compact = false,
}: {
  onHome: () => void;
  compact?: boolean;
}) {
  const { t } = useTranslation("prototype");
  return (
    <a
      href="/"
      className={`brand-link flex items-center gap-inline rounded-filter pr-2.5 text-inherit no-underline hover:bg-surface-brand-hover focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-focus-ring focus-visible:outline-offset-2 ${compact ? "compact-header:pr-0" : ""}`}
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
      <BrandMark name={t("brandName")} compact={compact} />
    </a>
  );
}

export function SiteHeaderLayout({
  fullWidth,
  roomHeader = false,
  contentRef,
  children,
}: {
  fullWidth: boolean;
  roomHeader?: boolean;
  contentRef?: Ref<HTMLDivElement>;
  children: ReactNode;
}) {
  const { t } = useTranslation("prototype");
  return (
    <header
      data-room-header={roomHeader ? "" : undefined}
      className={`site-header relative z-2 flex flex-none basis-site-header items-center border-0 border-b border-solid border-border-shell bg-surface-raised ${fullWidth ? "px-4" : ""}`}
      role="banner"
      aria-label={t("brandName")}
    >
      <div
        ref={contentRef}
        className={`mx-auto flex items-center justify-between ${fullWidth ? "w-full" : "w-site-content-width px-8 chat-mobile:px-4"}`}
      >
        {children}
      </div>
    </header>
  );
}

export function SiteHeader({
  signedIn,
  sidebarHidden,
  onToggleSidebar,
  onHome,
  onSettings,
  children,
}: {
  signedIn: boolean;
  sidebarHidden: boolean;
  onToggleSidebar: () => void;
  onHome: () => void;
  onSettings: () => void;
  children: ReactNode;
}) {
  const { t } = useTranslation("prototype");
  return (
    <SiteHeaderLayout fullWidth={signedIn}>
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
        <SiteHeaderBrand onHome={onHome} compact={!signedIn} />
      </div>
      <div
        className={`header-group flex items-center gap-inline ${signedIn ? "" : "compact-header:gap-1.5"}`}
      >
        {!signedIn && (
          <HeaderControl>
            <button
              type="button"
              aria-label={t("settings")}
              onClick={onSettings}
            >
              <Settings size={21} aria-hidden="true" />
            </button>
          </HeaderControl>
        )}
        {children}
      </div>
    </SiteHeaderLayout>
  );
}
