import type { ReactNode } from "react";
import { MessagesSquare, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { SiteLinksMenu } from "../SiteLinksMenu/SiteLinksMenu";

export function SiteHeader({
  signedIn,
  sidebarHidden,
  onToggleSidebar,
  onHome,
  onNavigate,
  titles,
  children,
}: {
  signedIn: boolean;
  sidebarHidden: boolean;
  onToggleSidebar: () => void;
  onHome: () => void;
  onNavigate: (page: "terms" | "privacy") => void;
  titles: { terms: string; privacy: string };
  children: ReactNode;
}) {
  return (
    <header
      className="site-header relative z-2 flex flex-none basis-site-header items-center justify-between border-0 border-b border-solid border-border-shell bg-surface-raised px-4"
      role="banner"
      aria-label="Winkly"
    >
      <div className="header-group flex items-center gap-inline">
        {signedIn && (
          <button
            type="button"
            className="header-control chats-toggle"
            aria-label={sidebarHidden ? "Expand chats" : "Collapse chats"}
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
        )}
        <a
          href="/"
          className="brand-link flex items-center gap-inline rounded-filter pr-2.5 text-inherit no-underline"
          aria-label="Winkly home"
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
          <span className="brand-mark">
            <MessagesSquare size={24} aria-hidden="true" />
          </span>
          <span className="brand-name text-base font-bold tracking-brand">
            Winkly
          </span>
        </a>
      </div>
      <div className="header-group flex items-center gap-inline">
        <SiteLinksMenu onNavigate={onNavigate} titles={titles} />
        {children}
      </div>
    </header>
  );
}
