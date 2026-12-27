import { MessagesSquare, type LucideIcon } from "lucide-react";
import { useTranslation } from "react-i18next";

export function RoomsHero({
  icons,
  description,
  title,
  headingLevel: Heading = "h1",
}: {
  icons: { id: string; theme: string; icon: LucideIcon }[];
  description?: string;
  title?: string;
  headingLevel?: "h1" | "h2";
}) {
  const { t } = useTranslation("prototype");
  return (
    <div className="rooms-hero @container w-full border-0 border-b border-solid border-border-hero bg-rooms-hero">
      <div className="rooms-hero-content mx-auto grid min-h-rooms-hero w-site-content-width grid-cols-rooms-hero items-center gap-8 px-8 py-rooms-hero-inset compact-rooms:min-h-auto compact-rooms:grid-cols-1 chat-mobile:px-4">
        <div className="flex min-w-0 max-w-rooms-hero-copy flex-col gap-2">
          <Heading className="font-rooms-hero text-rooms-hero! leading-rooms-hero font-normal tracking-rooms-hero! text-balance wrap-break-word">
            {title ?? t("roomsHeroTitle")}
          </Heading>
          <p className="max-w-rooms-hero-description text-rooms-hero-description leading-7 text-text-primary">
            {description ?? t("roomsHeroDescription")}
          </p>
        </div>
        <div
          className="rooms-hero-art relative aspect-square compact-rooms:hidden"
          aria-hidden="true"
        >
          {icons.map(({ id, theme, icon: Icon }) => (
            <span
              key={id}
              className="rooms-decor-icon absolute grid size-10 animate-rooms-icon place-items-center rounded-card border border-solid border-room-border bg-room-tint text-room-accent shadow-hero-icon motion-reduce:animate-none nth-1:top-room-icon-north nth-1:left-room-icon-center nth-1:room-float-north nth-2:top-room-icon-upper nth-2:left-room-icon-right nth-2:room-float-northeast nth-3:top-room-icon-lower nth-3:left-room-icon-right nth-3:room-float-southeast nth-4:top-room-icon-south nth-4:left-room-icon-center nth-4:room-float-south nth-5:top-room-icon-lower nth-5:left-room-icon-left nth-5:room-float-southwest nth-6:top-room-icon-upper nth-6:left-room-icon-left nth-6:room-float-northwest"
              data-room-theme={theme}
            >
              <Icon size={20} />
            </span>
          ))}
          <div className="absolute inset-0 grid place-items-center text-white drop-shadow-hero-glow">
            <MessagesSquare size={48} />
          </div>
        </div>
      </div>
    </div>
  );
}
