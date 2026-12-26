import { Hash, type LucideIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useRooms } from "../../../../../legacy/components/Lobby";
import type { RoomCategory } from "../../../../../../../shared/roomCategories.mjs";
import { RoomSection } from "../RoomSection/RoomSection";

export function LiveRoomList({
  sections,
}: {
  sections: {
    category: RoomCategory;
    title: string;
    description: string;
    theme: string;
    icon: LucideIcon;
  }[];
}) {
  const { t } = useTranslation("prototype");
  const { state, retry, liveUpdates } = useRooms(true);

  if (state.status === "loading")
    return <p role="status">{t("liveRoomsLoading")}</p>;

  if (state.status === "error")
    return (
      <div role="alert" className="space-y-3">
        <p>{t("liveRoomsError")}</p>
        <button
          type="button"
          className="rounded-option border-0 bg-surface-tab px-3 py-2 text-text-primary hover:bg-surface-hover"
          onClick={retry}
        >
          {t("liveRoomsRetry")}
        </button>
      </div>
    );

  if (state.rooms.length === 0)
    return (
      <div role="status">
        <p>{t("liveRoomsEmpty")}</p>
        {!liveUpdates && <p>{t("liveRoomsUpdatesUnavailable")}</p>}
      </div>
    );

  return (
    <>
      {!liveUpdates && (
        <p role="status" className="col-span-full text-label text-text-muted">
          {t("liveRoomsUpdatesUnavailable")}
        </p>
      )}
      {sections.map(({ category, title, description, theme, icon: Icon }) => {
        const rooms = state.rooms.filter(
          (room) => (room.category ?? "casual") === category,
        );
        if (!rooms.length) return null;
        return (
          <RoomSection
            key={category}
            title={title}
            description={description}
            theme={theme}
            icon={<Icon size={20} aria-hidden="true" />}
            interactive={false}
          >
            <ul className="m-0 list-none p-1.5">
              {rooms.map((room) => (
                <li
                  key={room.slug}
                  className="flex min-h-room-row min-w-0 items-center gap-2.5 px-3 py-control-inset"
                  title={room.description ?? undefined}
                >
                  <Hash
                    size={17}
                    className="shrink-0 text-room-accent"
                    aria-hidden="true"
                  />
                  <span className="min-w-0 flex-1 truncate text-body font-semibold">
                    {room.name}
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-caption text-text-room-meta">
                    <span
                      className="size-status-indicator rounded-full bg-status-online"
                      aria-hidden="true"
                    />
                    {room.memberCount === undefined
                      ? t("liveRoomsCountUnavailable")
                      : t("liveRoomsCount", { count: room.memberCount })}
                  </span>
                </li>
              ))}
            </ul>
          </RoomSection>
        );
      })}
    </>
  );
}
