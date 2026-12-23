import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ScrollArea } from "../../layout/ScrollArea/ScrollArea";
import { Conversation } from "../../layout/Conversation/Conversation";

export function RoomsOverview({
  hero,
  children,
}: {
  hero: ReactNode;
  children: ReactNode;
}) {
  const { t } = useTranslation("prototype");
  return (
    <Conversation flat>
      <section className="rooms-overview" aria-label={t("exploreRooms")}>
        <ScrollArea className="rooms-overview-scroll min-h-0 flex-1 overflow-y-auto">
          {hero}
          <div className="rooms-overview-content mx-auto w-rooms-overview-width p-8 chat-mobile:px-4 chat-mobile:pt-5 chat-mobile:pb-7">
            <div className="rooms-groups grid auto-rows-fr grid-cols-room-groups gap-4">
              {children}
            </div>
          </div>
        </ScrollArea>
      </section>
    </Conversation>
  );
}
