import type { ReactNode } from "react";

export function MessageAvatar({
  children,
  className = "",
  small = false,
}: {
  children?: ReactNode;
  className?: string;
  small?: boolean;
}) {
  return (
    <span
      className={`message-avatar grid shrink-0 place-items-center rounded-full bg-avatar-placeholder text-micro font-bold text-text-avatar [&_img]:size-full [&_img]:rounded-full [&_img]:object-cover ${small ? "size-quote-avatar" : "size-9"} ${className}`}
      aria-hidden="true"
    >
      {children}
    </span>
  );
}
