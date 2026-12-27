import { Ban, BellOff, Flag, Star } from "lucide-react";
import { useTranslation } from "react-i18next";

export function FavoriteTag() {
  const { t } = useTranslation("prototype");
  return (
    <span
      className="favorite-tag inline-flex shrink-0 text-favorite [&_svg]:fill-current"
      role="img"
      aria-label={t("favorite")}
      title={t("favorite")}
    >
      <Star size={14} aria-hidden="true" />
    </span>
  );
}

export function MutedTag() {
  const { t } = useTranslation("prototype");
  return (
    <span
      className="muted-tag inline-flex shrink-0"
      role="img"
      aria-label={t("notificationsOff")}
      title={t("notificationsOff")}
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
  const { t } = useTranslation("prototype");
  return (
    <>
      {blocked && (
        <span
          className="blocked-tag inline-flex shrink-0 text-blocked"
          role="img"
          aria-label={t("blocked")}
          title={t("blocked")}
        >
          <Ban size={14} aria-hidden="true" />
        </span>
      )}
      {reported && (
        <span
          className="reported-tag inline-flex shrink-0 text-reported"
          role="img"
          aria-label={t("reportedBlocked")}
          title={t("reportedBlocked")}
        >
          <Flag size={14} aria-hidden="true" />
        </span>
      )}
    </>
  );
}
