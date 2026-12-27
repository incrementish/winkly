import { cloneElement, type ReactElement } from "react";

export function ConversationLayout({
  children,
}: {
  children: ReactElement<{ className?: string }>;
}) {
  return cloneElement(children, {
    className: `conversation-layout relative flex min-h-0 min-w-0 flex-1 overflow-hidden chat-mobile:contents ${children.props.className ?? ""}`,
  });
}

export function Conversation({
  children,
  flat = false,
}: {
  children: ReactElement<{ className?: string }>;
  flat?: boolean;
}) {
  return cloneElement(children, {
    className: `conversation relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden border border-solid border-border-shell chat-mobile:row-start-1 chat-mobile:col-start-1 chat-mobile:m-0 chat-mobile:hidden chat-mobile:h-full chat-mobile:w-full chat-mobile:rounded-none chat-mobile:border-0 chat-mobile:[.show-chat_&]:flex chat-mobile:[.show-chat.show-room-members_&]:hidden ${flat ? "m-0 rounded-none bg-transparent" : "m-2.5 rounded-event bg-surface-raised"} ${children.props.className ?? ""}`,
  });
}
