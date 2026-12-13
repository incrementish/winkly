import { Ban, Star, UserCheck } from "lucide-react";
import { useTranslation } from "react-i18next";
import { ActionMenuItem } from "./ActionMenu";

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
  if (unavailable && !favorite) return null;
  return (
    <ActionMenuItem disabled={disabled} onClick={onClick}>
      <Star aria-hidden="true" className="size-4" />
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
      {blocked ? (
        <UserCheck aria-hidden="true" className="size-4" />
      ) : (
        <Ban aria-hidden="true" className="size-4" />
      )}
      {t(blocked ? "members.unblock" : "members.block")}
    </ActionMenuItem>
  );
}
