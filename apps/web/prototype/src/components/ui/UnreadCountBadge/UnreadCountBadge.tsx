import type { ReactNode } from "react";

export function UnreadCountBadge({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={`whitespace-nowrap rounded-full bg-amber-400 px-1.5 text-xs font-bold text-neutral-950 ${className}`}
    >
      {children}
    </span>
  );
}
