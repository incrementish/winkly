import { Ban, Star } from "lucide-react";
import { useTranslation } from "react-i18next";
import { ActionMenuItem } from "../../ui/ActionMenu/ActionMenu";

export function FavoritePersonAction({
  favorite,
  unavailable,
  disabled,
  onClick,
}: {
  favorite: boolean;
  unavailable: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  const { t } = useTranslation();
  if (unavailable) return null;
  return (
    <ActionMenuItem disabled={disabled} onClick={onClick}>
      <Star
        aria-hidden="true"
        size={18}
        fill={favorite ? "currentColor" : "none"}
      />
      {t(favorite ? "members.removeFavorite" : "members.addFavorite")}
    </ActionMenuItem>
  );
}

export function BlockPersonAction({
  blocked,
  disabled,
  onClick,
}: {
  blocked: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  const { t } = useTranslation();
  return (
    <ActionMenuItem disabled={disabled} onClick={onClick}>
      <Ban
        aria-hidden="true"
        size={18}
        fill={blocked ? "currentColor" : "none"}
        fillOpacity={0.25}
      />
      {t(blocked ? "members.unblock" : "members.block")}
    </ActionMenuItem>
  );
}
