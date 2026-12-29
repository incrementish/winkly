import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn } from "storybook/test";
import { Ban } from "lucide-react";
import { Notice } from "./Notice";

const meta = {
  title: "Live UI/Notice",
  component: Notice,
  args: {
    role: "alert",
    children: "Something went wrong",
    icon: Ban,
    onDismiss: fn(),
    dismissLabel: "Dismiss notice",
  },
} satisfies Meta<typeof Notice>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Dismissible: Story = {
  play: async ({ canvas, userEvent, args }) => {
    const notice = canvas.getByRole("alert");
    await expect(notice.querySelector("svg")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
    await userEvent.click(canvas.getByRole("button"));
    await expect(args.onDismiss).toHaveBeenCalledOnce();
  },
};
