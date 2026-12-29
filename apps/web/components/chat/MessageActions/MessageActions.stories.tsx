import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { i18n } from "../../../src/sharedI18n";
import { MessageActions } from "./MessageActions";

function ActionsExample({
  own,
  readOnly,
  canReply,
}: {
  own: boolean;
  readOnly: boolean;
  canReply: boolean;
}) {
  const [reactions, setReactions] = useState<string[]>([]);
  const [notice, setNotice] = useState("");
  return (
    <div className="w-85 max-w-full bg-surface-base p-8 pt-36 text-white">
      <div className="message-interaction relative [&_.message-actions]:visible!">
        <span
          className="rounded-xl bg-surface-bubble-preview p-3"
          aria-describedby="example-sent-at"
        >
          Hello there!
        </span>
        <MessageActions
          time="10:32"
          timeId="example-sent-at"
          own={own}
          readOnly={readOnly}
          reactions={reactions}
          onToggleReaction={(emoji) =>
            setReactions((current) =>
              current.includes(emoji)
                ? current.filter((value) => value !== emoji)
                : [...current, emoji],
            )
          }
          onReply={canReply ? () => setNotice("Reply selected") : undefined}
          onReport={() => setNotice("Report selected")}
        />
      </div>
      {notice && <p role="status">{notice}</p>}
    </div>
  );
}

const meta = {
  title: "Chat/Message actions",
  component: ActionsExample,
  args: { own: false, readOnly: false, canReply: true },
} satisfies Meta<typeof ActionsExample>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Received: Story = {
  play: async ({ canvas, userEvent }) => {
    const reaction = canvas.getByRole("button", {
      name: i18n.t("prototype:reactWith", { name: "👍" }),
    });
    await userEvent.click(reaction);
    await expect(reaction).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(reaction);
    await expect(reaction).toHaveAttribute("aria-pressed", "false");
    await userEvent.click(
      canvas.getByRole("button", { name: i18n.t("prototype:replyToMessage") }),
    );
    await expect(canvas.getByRole("status")).toHaveTextContent(
      "Reply selected",
    );
    await userEvent.click(
      canvas.getByRole("button", { name: i18n.t("prototype:reportMessage") }),
    );
    await expect(canvas.getByRole("status")).toHaveTextContent(
      "Report selected",
    );
  },
};
export const ReadOnly: Story = { args: { readOnly: true } };
export const Request: Story = { args: { canReply: false } };
export const Own: Story = { args: { own: true } };
