import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ScrollArea } from "../../layout/ScrollArea/ScrollArea";
import { Conversation } from "../../layout/Conversation/Conversation";
import { SiteFooter, type SitePage } from "../../layout/SiteFooter/SiteFooter";

export function RoomsOverview({
  hero,
  notice,
  children,
  onNavigate,
  openLinksInNewTab,
}: {
  hero: ReactNode;
  notice?: ReactNode;
  children: ReactNode;
  onNavigate: (page: SitePage) => void;
  openLinksInNewTab?: boolean;
}) {
  const { t } = useTranslation("prototype");
  return (
    <Conversation flat>
      <section className="rooms-overview" aria-label={t("exploreRooms")}>
        <ScrollArea className="rooms-overview-scroll min-h-0 flex-1 overflow-y-auto [&_.scroll-content]:flex [&_.scroll-content]:min-h-full [&_.scroll-content]:flex-col">
          {hero}
          <div className="rooms-overview-content mx-auto w-site-content-width p-8 chat-mobile:px-4 chat-mobile:pt-5 chat-mobile:pb-7">
            {notice}
            <div className="rooms-groups grid auto-rows-fr grid-cols-room-groups gap-4">
              {children}
            </div>
          </div>
          <SiteFooter
            onNavigate={onNavigate}
            openInNewTab={openLinksInNewTab}
          />
        </ScrollArea>
      </section>
    </Conversation>
  );
}
