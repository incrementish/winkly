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
      className={`status-dot ${presence} absolute right-[2%] bottom-[2%] size-1/4 min-h-3 min-w-3 rounded-full border-2 border-solid border-surface-base data-[presence=online]:bg-status-online data-[presence=inactive]:bg-status-inactive data-[presence=offline]:bg-status-offline`}
      data-presence={presence}
      aria-hidden="true"
    />
  );
}

export function Avatar(props: AvatarProps) {
  const { color, small = false } = props;
  return (
    <span
      className={`avatar ${color} ${small ? "avatar-small size-10 text-caption" : "size-avatar text-body"} relative grid shrink-0 place-items-center rounded-full font-avatar text-white data-[avatar-color=lavender]:bg-avatar-lavender data-[avatar-color=peach]:bg-avatar-peach data-[avatar-color=mint]:bg-avatar-mint data-[avatar-color=gold]:bg-avatar-gold data-[avatar-color=blue]:bg-avatar-blue data-[avatar-color=moderator-avatar]:bg-avatar-moderator ${props.kind === "room" && props.theme !== undefined ? "bg-room-avatar" : ""}`}
      data-room-theme={props.kind === "room" ? props.theme : undefined}
      data-avatar-color={
        props.kind === "room" && props.theme !== undefined ? undefined : color
      }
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
