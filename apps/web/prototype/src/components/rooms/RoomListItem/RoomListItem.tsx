import { ArrowRight, Hash } from "lucide-react";
import { useTranslation } from "react-i18next";
import { FavoriteTag } from "../../people/PersonTags/PersonTags";

export function RoomListItem({
  name,
  fullName,
  description,
  people,
  joined = false,
  favorite = false,
  disabled = false,
  countLabel,
  onOpen,
}: {
  name: string;
  fullName: string;
  description: string;
  people?: number;
  joined?: boolean;
  favorite?: boolean;
  disabled?: boolean;
  countLabel?: string;
  onOpen: () => void;
}) {
  const { t } = useTranslation("prototype");
  return (
    <button
      type="button"
      data-grid-item={disabled ? undefined : ""}
      disabled={disabled}
      className="room-list-row flex min-h-room-row w-full min-w-0 items-center gap-2.5 rounded-option border-0 bg-transparent px-3 py-control-inset text-left text-inherit enabled:hover:bg-surface-option-selected focus-visible:bg-surface-option-selected focus-visible:outline-none! disabled:opacity-50"
      onClick={onOpen}
      title={description}
    >
      <Hash
        size={17}
        className="shrink-0 text-room-accent"
        aria-hidden="true"
      />
      <span className="flex min-w-0 flex-1 items-center gap-inline-tight text-body font-semibold">
        <span className="truncate" aria-hidden="true">
          {name}
        </span>
        <span className="sr-only">{fullName}</span>
        {favorite && <FavoriteTag />}
      </span>
      <span
        className="inline-flex items-center gap-1.5 text-caption text-text-room-meta"
        aria-hidden="true"
      >
        <span className="size-status-indicator rounded-full bg-status-online" />
        {people ?? "—"}
      </span>
      <span className="sr-only">
        {countLabel ??
          (people === undefined
            ? t("liveRoomsCountUnavailable")
            : t(joined ? "roomHereOpen" : "roomHereJoin", { count: people }))}
      </span>
      <ArrowRight
        size={15}
        className="shrink-0 text-room-accent"
        aria-hidden="true"
      />
    </button>
  );
}
