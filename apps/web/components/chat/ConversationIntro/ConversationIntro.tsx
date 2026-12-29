import type { ReactNode } from "react";

type ConversationIntroProps = {
  avatar: ReactNode;
  name: string;
  description: ReactNode;
  detail?: boolean;
  requestMessage?: ReactNode;
  children?: ReactNode;
};

export function ConversationIntro({
  avatar,
  name,
  description,
  detail = false,
  requestMessage,
  children,
}: ConversationIntroProps) {
  return (
    <div className="conversation-intro flex flex-col items-center py-7 text-center [&_.avatar]:size-avatar-large [&_.avatar]:text-intro-avatar">
      {avatar}
      <h3 className="mt-3! text-intro-title">{name}</h3>
      <p
        className={`text-text-faint ${detail ? "mt-9! text-label" : "mt-inline-tight! text-caption"}`}
      >
        {description}
      </p>
      {requestMessage !== undefined && (
        <blockquote
          className="intro-request mx-0 mt-3 mb-0 max-w-intro-request-max rounded-card bg-surface-hover px-3.5 py-control-inset text-body leading-5 whitespace-pre-wrap text-text-primary wrap-anywhere [&:has(>[data-message])]:bg-transparent [&:has(>[data-message])]:p-0"
          data-message-id="contact-request"
        >
          {requestMessage}
        </blockquote>
      )}
      {children && (
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          {children}
        </div>
      )}
    </div>
  );
}
