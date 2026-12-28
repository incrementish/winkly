import type { ReactNode } from "react";
import { PresenceDot } from "../Avatar/Avatar";

export function ProfileHeader({
  avatarSrc,
  avatar,
  presence,
  status,
  badges,
  hasActions = false,
  children,
}: {
  avatarSrc?: string;
  avatar?: ReactNode;
  presence?: "online" | "inactive" | "offline";
  status?: string;
  badges?: ReactNode;
  hasActions?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="flex items-center gap-4 text-left">
      {avatar ??
        (avatarSrc && (
          <span className="profile-avatar relative block size-avatar-large shrink-0 [&_.status-dot]:border-surface-raised">
            <img
              className="size-avatar-large rounded-full bg-avatar-placeholder object-cover"
              src={avatarSrc}
              alt=""
            />
            {presence && <PresenceDot presence={presence} />}
          </span>
        ))}
      <div className="min-w-0 flex-1">
        <div className={hasActions ? "pr-24" : "pr-11"}>{children}</div>
        {(status || badges) && (
          <div className="mt-1.5 flex flex-wrap items-center gap-inline-compact">
            {status && <p className="text-label text-text-muted">{status}</p>}
            {badges}
          </div>
        )}
      </div>
    </div>
  );
}
