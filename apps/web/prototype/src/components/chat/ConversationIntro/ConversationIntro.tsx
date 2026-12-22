import type { ReactNode } from "react";

type ConversationIntroProps = {
  avatar: ReactNode;
  name: string;
  description: string;
  detail?: boolean;
  requestMessage?: string;
};

export function ConversationIntro({
  avatar,
  name,
  description,
  detail = false,
  requestMessage,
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
          className="intro-request mx-0 mt-3 mb-0 max-w-intro-request-max rounded-card bg-surface-hover px-3.5 py-control-inset text-body leading-5 whitespace-pre-wrap text-text-primary wrap-anywhere"
          data-message-id="contact-request"
        >
          {requestMessage}
        </blockquote>
      )}
    </div>
  );
}
