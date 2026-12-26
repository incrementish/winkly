import { LogOut } from "lucide-react";
import { useTranslation } from "react-i18next";

import type { Room } from "../api";
import { groupRooms, roomVars, type RoomGroup } from "../roomThemes";
import { RoomIcon } from "./RoomIcon";
import { ContentHeading } from "./Typography";

const GROUP_LABELS = {
  admin: "room.groupAdmin",
  open: "room.groupOpen",
  topics: "room.groupTopics",
} as const satisfies Record<RoomGroup, string>;

export function RoomHeading({ slug, name }: { slug: string; name: string }) {
  return (
    <ContentHeading
      id="room-heading"
      className="flex min-w-0 items-center gap-1.5 px-2"
    >
      <RoomIcon slug={slug} />
      <span className="truncate">{name}</span>
    </ContentHeading>
  );
}

export function RoomNavigation({
  rooms,
  slug,
  disabled,
  onSelect,
  onLeave,
}: {
  rooms: Room[];
  slug: string;
  disabled: boolean;
  onSelect: (room: Room) => void;
  onLeave: () => void;
}) {
  const { t, i18n } = useTranslation();
  return (
    <div className="room-navigation">
      <div className="room-navigation-header">
        <h3 className="px-2 text-sm font-semibold text-neutral-300">
          {t("lobby.heading")}
        </h3>
      </div>
      <div className="room-navigation-list">
        <nav aria-label={t("lobby.heading")}>
          {groupRooms(rooms, i18n.language).map(
            ({ group, rooms: inGroup }, index) => (
              <section
                key={group}
                className={
                  index > 0 ? "mt-3 border-t border-neutral-800 pt-3" : ""
                }
              >
                <h4 className="px-2 py-1 text-xs font-medium tracking-wide text-neutral-500 uppercase">
                  {t(GROUP_LABELS[group])}
                </h4>
                {inGroup.map((room) => (
                  <button
                    key={room.slug}
                    type="button"
                    disabled={disabled}
                    onClick={() => {
                      if (room.slug !== slug) onSelect(room);
                    }}
                    aria-label={t("lobby.join", { name: room.name })}
                    aria-current={room.slug === slug ? "page" : undefined}
                    data-selected={room.slug === slug ? "" : undefined}
                    style={roomVars(room.slug)}
                    className="glass-item flex w-full items-center gap-2 rounded px-2 py-1.5 text-left disabled:cursor-default disabled:opacity-50 data-selected:bg-(--room-accent)/15 data-selected:font-medium data-selected:text-(--room-accent) data-selected:ring-1 data-selected:ring-inset data-selected:ring-(--room-accent)/40 focus-visible:outline-2 focus-visible:outline-indigo-400"
                  >
                    <RoomIcon slug={room.slug} className="size-4" />
                    <span className="min-w-0 flex-1 break-words">
                      {room.name}
                    </span>
                    {typeof room.memberCount === "number" && (
                      <span
                        aria-hidden="true"
                        className="pl-3 text-xs font-normal text-neutral-400 tabular-nums"
                      >
                        {typeof room.maxMembers === "number"
                          ? `${room.memberCount}/${room.maxMembers}`
                          : room.memberCount}
                      </span>
                    )}
                  </button>
                ))}
              </section>
            ),
          )}
        </nav>
        <button
          type="button"
          onClick={onLeave}
          className="glass-item mt-4 flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-red-300 focus-visible:outline-2 focus-visible:outline-indigo-400"
        >
          <LogOut aria-hidden="true" className="size-4 shrink-0" />
          {t("room.leave")}
        </button>
      </div>
    </div>
  );
}
