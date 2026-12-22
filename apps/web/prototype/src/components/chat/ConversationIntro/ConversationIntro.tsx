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
    <div className="conversation-intro flex flex-col items-center py-7 text-center [&_.avatar]:size-[72px] [&_.avatar]:text-[19px]">
      {avatar}
      <h3 className="mt-3! text-[16px]">{name}</h3>
      <p
        className={`text-text-faint ${detail ? "mt-9! text-[13px]" : "mt-[5px]! text-[12px]"}`}
      >
        {description}
      </p>
      {requestMessage !== undefined && (
        <blockquote
          className="intro-request mx-0 mt-3 mb-0 max-w-[min(420px,90%)] rounded-[16px] bg-surface-hover px-[14px] py-[9px] text-[14px] leading-5 whitespace-pre-wrap text-text-primary [overflow-wrap:anywhere]"
          data-message-id="contact-request"
        >
          {requestMessage}
        </blockquote>
      )}
    </div>
  );
}
