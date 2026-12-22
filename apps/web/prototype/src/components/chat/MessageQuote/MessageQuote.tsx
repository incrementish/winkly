import type { ReactNode } from "react";

export function MessageQuote({
  avatarSrc,
  author,
  children,
}: {
  avatarSrc: string;
  author: string;
  children: ReactNode;
}) {
  return (
    <span className="message-quote mb-1.5 grid min-w-0 grid-cols-[28px_minmax(0,1fr)] items-center gap-2 rounded-lg border border-solid border-border-quote bg-surface-quote px-2 py-[7px] text-left text-xs leading-4">
      <span className="message-avatar message-quote-avatar" aria-hidden="true">
        <img src={avatarSrc} alt="" />
      </span>
      <span className="message-quote-copy grid min-w-0 grid-cols-[minmax(0,1fr)] gap-0.5">
        <span className="message-quote-author truncate font-semibold">
          <span className="sr-only">Replying to </span>
          {author}
        </span>
        <span className="message-quote-text truncate">{children}</span>
      </span>
    </span>
  );
}
