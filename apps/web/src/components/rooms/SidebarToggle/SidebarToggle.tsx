import { MessageSquareText } from "lucide-react";
import type { ButtonHTMLAttributes } from "react";
import { useTranslation } from "react-i18next";
import { SIDEBAR_UNREAD_EXACT_LIMIT } from "../../../../../../shared/memberProtocol.mjs";
import { UnreadCountBadge } from "../../../../components/ui/UnreadCountBadge/UnreadCountBadge";
import { useMemberFeatures } from "../../people/MemberFeatures/memberFeaturesContext";

export function SidebarToggle({
  open,
  unread,
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  open: boolean;
  unread: number;
}) {
  const { t } = useTranslation();
  const features = useMemberFeatures();
  const count = Math.min(
    SIDEBAR_UNREAD_EXACT_LIMIT + 1,
    unread + (features?.simulationFavoritesOnly ? 0 : (features?.unread ?? 0)),
  );
  const label = t(open ? "room.hidePanel" : "room.showPanel");
  return (
    <button
      {...props}
      type="button"
      className={`${className} ${open ? "bg-surface-selected!" : "bg-surface-hover!"} hover:bg-surface-active!`}
      aria-label={`${label}${count > 0 ? `, ${count > SIDEBAR_UNREAD_EXACT_LIMIT ? t("dm.unreadOverflow", { limit: SIDEBAR_UNREAD_EXACT_LIMIT }) : t("dm.unread", { count })}` : ""}`}
      title={features?.error ? t("errors.unavailable") : label}
      aria-expanded={open}
    >
      <MessageSquareText aria-hidden="true" size={21} />
      {count > 0 && (
        <UnreadCountBadge className="absolute -bottom-1 -right-1">
          {count > SIDEBAR_UNREAD_EXACT_LIMIT
            ? `${SIDEBAR_UNREAD_EXACT_LIMIT}+`
            : count}
        </UnreadCountBadge>
      )}
    </button>
  );
}
