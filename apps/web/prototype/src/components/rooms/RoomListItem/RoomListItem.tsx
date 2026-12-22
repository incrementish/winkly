import { ArrowRight, Hash } from "lucide-react";
import { FavoriteTag } from "../../people/PersonTags/PersonTags";

export function RoomListItem({
  name,
  fullName,
  description,
  people,
  joined = false,
  favorite = false,
  onOpen,
}: {
  name: string;
  fullName: string;
  description: string;
  people: number;
  joined?: boolean;
  favorite?: boolean;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      className="room-list-row flex min-h-[43px] w-full min-w-0 items-center gap-2.5 rounded-lg border-0 bg-transparent px-3 py-[9px] text-left text-inherit hover:bg-surface-room-hover"
      onClick={onOpen}
      title={description}
    >
      <Hash
        size={17}
        className="shrink-0 text-[var(--room-accent)]"
        aria-hidden="true"
      />
      <span className="flex min-w-0 flex-1 items-center gap-[5px] text-[14px] font-semibold">
        <span className="truncate" aria-hidden="true">
          {name}
        </span>
        <span className="sr-only">{fullName}</span>
        {favorite && <FavoriteTag />}
      </span>
      <span
        className="inline-flex items-center gap-1.5 text-[12px] text-text-room-meta"
        aria-hidden="true"
      >
        <span className="size-[7px] rounded-full bg-status-online" />
        {people}
      </span>
      <span className="sr-only">
        {people} here, {joined ? "open room" : "join room"}
      </span>
      <ArrowRight
        size={15}
        className="shrink-0 text-[var(--room-accent)]"
        aria-hidden="true"
      />
    </button>
  );
}
