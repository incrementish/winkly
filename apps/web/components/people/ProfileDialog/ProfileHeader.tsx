import type { ReactNode } from "react";
import { PresenceDot } from "../Avatar/Avatar";

export function ProfileHeader({
  avatarSrc,
  avatar,
  presence,
  status,
  children,
}: {
  avatarSrc?: string;
  avatar?: ReactNode;
  presence?: "online" | "inactive" | "offline";
  status?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-center gap-4 pr-11 text-left">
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
        {children}
        {status && (
          <p className="mt-1.5! text-label text-text-muted">{status}</p>
        )}
      </div>
    </div>
  );
}
