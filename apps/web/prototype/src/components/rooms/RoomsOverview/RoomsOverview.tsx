import type { ReactNode } from "react";
import { ScrollArea } from "../../layout/ScrollArea/ScrollArea";

export function RoomsOverview({
  hero,
  children,
}: {
  hero: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="conversation rooms-overview" aria-label="Explore rooms">
      <ScrollArea className="rooms-overview-scroll">
        {hero}
        <div className="rooms-overview-content mx-auto w-rooms-overview-width p-8">
          <div className="rooms-groups grid auto-rows-fr gap-4">{children}</div>
        </div>
      </ScrollArea>
    </section>
  );
}
