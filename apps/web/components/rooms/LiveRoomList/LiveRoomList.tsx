import { type LucideIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { Room } from "../../../src/api";
import { useRooms } from "../../../src/components/rooms/Lobby/Lobby";
import { sortCategoryRooms } from "../../../src/roomThemes";
import type { RoomCategory } from "../../../../../shared/roomCategories.mjs";
import { RoomListItem } from "../RoomListItem/RoomListItem";
import { RoomListGroups, RoomSection } from "../RoomSection/RoomSection";

export function LiveRoomList({
  sections,
  onOpen,
  joinedRooms,
  busy,
}: {
  sections: {
    category: RoomCategory;
    title: string;
    description: string;
    theme: string;
    icon: LucideIcon;
  }[];
  onOpen: (room: Room) => void;
  joinedRooms: string[];
  busy: boolean;
}) {
  const { t, i18n } = useTranslation("prototype");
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
        const rooms = sortCategoryRooms(
          state.rooms.filter(
            (room) => (room.category ?? "casual") === category,
          ),
          i18n.language,
        );
        if (!rooms.length) return null;
        return (
          <RoomSection
            key={category}
            title={title}
            description={description}
            theme={theme}
            icon={<Icon size={20} aria-hidden="true" />}
          >
            <RoomListGroups
              rooms={rooms}
              renderRoom={(room) => (
                <RoomListItem
                  key={room.slug}
                  name={room.name}
                  fullName={room.name}
                  description={room.description ?? ""}
                  people={room.memberCount}
                  joined={joinedRooms.includes(room.slug)}
                  disabled={busy}
                  onOpen={() => onOpen(room)}
                />
              )}
            />
          </RoomSection>
        );
      })}
    </>
  );
}
