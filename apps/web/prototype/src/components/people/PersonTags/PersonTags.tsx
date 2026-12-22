import { Ban, BellOff, Flag, Star } from "lucide-react";

export function FavoriteTag() {
  return (
    <span
      className="favorite-tag inline-flex shrink-0 text-favorite [&_svg]:fill-current"
      role="img"
      aria-label="Favorite"
      title="Favorite"
    >
      <Star size={14} aria-hidden="true" />
    </span>
  );
}

export function MutedTag() {
  return (
    <span
      className="muted-tag inline-flex shrink-0"
      role="img"
      aria-label="Notifications off"
      title="Notifications off"
    >
      <BellOff size={14} aria-hidden="true" />
    </span>
  );
}

export function SafetyTags({
  blocked,
  reported,
}: {
  blocked: boolean;
  reported: boolean;
}) {
  return (
    <>
      {blocked && (
        <span
          className="blocked-tag inline-flex shrink-0 text-blocked"
          role="img"
          aria-label="Blocked"
          title="Blocked"
        >
          <Ban size={14} aria-hidden="true" />
        </span>
      )}
      {reported && (
        <span
          className="reported-tag inline-flex shrink-0 text-reported"
          role="img"
          aria-label="Reported and blocked"
          title="Reported and blocked"
        >
          <Flag size={14} aria-hidden="true" />
        </span>
      )}
    </>
  );
}
