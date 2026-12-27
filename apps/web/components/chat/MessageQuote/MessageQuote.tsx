import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { MessageAvatar } from "../../people/Avatar/MessageAvatar";

export function MessageQuote({
  avatarSrc,
  author,
  children,
}: {
  avatarSrc: string;
  author: string;
  children: ReactNode;
}) {
  const { t } = useTranslation("prototype");
  return (
    <span className="message-quote mb-1.5 grid min-w-0 grid-cols-message-quote items-center gap-2 rounded-lg border border-solid border-border-quote bg-surface-quote px-2 py-control-inset-compact text-left text-xs leading-4">
      <MessageAvatar small>
        <img src={avatarSrc} alt="" />
      </MessageAvatar>
      <span className="message-quote-copy grid min-w-0 grid-cols-1 gap-0.5">
        <span className="message-quote-author truncate font-semibold">
          <span className="sr-only">{t("replyTo", { name: author })}</span>
          <span aria-hidden="true">{author}</span>
        </span>
        <span className="message-quote-text truncate">{children}</span>
      </span>
    </span>
  );
}
