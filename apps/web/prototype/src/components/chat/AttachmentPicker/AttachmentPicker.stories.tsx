import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { AttachmentPicker } from "./AttachmentPicker";

function AttachmentPickerPreview() {
  const [selected, setSelected] = useState("");
  return (
    <div className="flex w-90 items-center gap-3 rounded-lg bg-surface-base p-3">
      <AttachmentPicker
        onEmoji={(emoji) => setSelected((value) => value + emoji)}
        onGif={setSelected}
        onYouTube={setSelected}
      />
      <span>{selected || "Choose an attachment"}</span>
    </div>
  );
}

const meta = {
  title: "Chat/Attachment picker",
  component: AttachmentPickerPreview,
} satisfies Meta<typeof AttachmentPickerPreview>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
