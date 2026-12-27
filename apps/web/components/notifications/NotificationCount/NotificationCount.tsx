import type { ComponentProps } from "react";

export function NotificationCount({
  className = "",
  badge = false,
  ...props
}: ComponentProps<"span"> & { badge?: boolean }) {
  return (
    <span
      {...props}
      className={`inline-block shrink-0 rounded-xl bg-accent text-center font-bold text-notification-count ${badge ? "min-w-5 px-inline-tight py-0.5 text-micro leading-4" : "min-w-6 px-inline-compact py-inset-minimal text-caption"} ${className}`}
    />
  );
}
