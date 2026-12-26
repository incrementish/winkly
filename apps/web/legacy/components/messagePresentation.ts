import {
  MESSAGE_BUBBLE_OWN_CLASS,
  MESSAGE_BUBBLE_RECEIVED_CLASS,
} from "../../prototype/src/components/chat/MessageBubble/MessageBubble";

const bubbles = {
  private: "border border-dashed border-amber-400/60 bg-amber-400/10",
  moderator:
    "border border-green-500/40 bg-green-900/30 font-bold text-green-300",
  sent: MESSAGE_BUBBLE_OWN_CLASS,
  received: MESSAGE_BUBBLE_RECEIVED_CLASS,
};

export function hasModeratorStyle(message: {
  role?: string;
  moderatorStyle?: boolean;
}) {
  return message.role === "moderator" && message.moderatorStyle !== false;
}

export function messagePresentation({
  mine,
  moderator,
  direct,
}: {
  mine: boolean;
  moderator: boolean;
  direct: boolean;
}) {
  const variant = direct
    ? "private"
    : moderator
      ? "moderator"
      : mine
        ? "sent"
        : "received";
  return {
    variant,
    side: mine ? "right" : "left",
    bubble: bubbles[variant],
    label: direct ? "text-amber-300" : moderator ? "text-green-400" : "",
  };
}
