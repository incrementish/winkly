import { Hash } from "lucide-react";

type Presence = "online" | "inactive" | "offline";

type AvatarProps = {
  color: string;
  small?: boolean;
} & (
  | { kind: "room"; theme?: string }
  | { kind: "person"; src: string; presence: Presence }
);

export function PresenceDot({ presence }: { presence: Presence }) {
  return (
    <span
      className={`status-dot ${presence} absolute right-0 bottom-0 size-3 rounded-full border-2 border-solid border-surface-base data-[presence=online]:bg-status-online data-[presence=inactive]:bg-status-inactive data-[presence=offline]:bg-status-offline`}
      data-presence={presence}
      aria-hidden="true"
    />
  );
}

export function Avatar(props: AvatarProps) {
  const { color, small = false } = props;
  return (
    <span
      className={`avatar ${color} ${small ? "avatar-small size-10 text-caption" : "size-avatar text-body"} relative grid shrink-0 place-items-center rounded-full font-avatar text-white`}
      data-room-theme={props.kind === "room" ? props.theme : undefined}
      aria-hidden="true"
    >
      {props.kind === "room" ? (
        <Hash size={small ? 15 : 21} />
      ) : (
        <>
          <img
            src={props.src}
            className="size-full rounded-full object-cover"
            alt=""
          />
          <PresenceDot presence={props.presence} />
        </>
      )}
    </span>
  );
}
