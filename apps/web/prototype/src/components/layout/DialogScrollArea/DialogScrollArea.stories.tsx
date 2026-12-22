import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { DialogTitle } from "@headlessui/react";
import { DialogScrollArea } from "./DialogScrollArea";
import { DialogFrame } from "../DialogFrame/DialogFrame";

function ScrollableDialogExample() {
  const [open, setOpen] = useState(true);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open dialog
      </button>
      <DialogFrame open={open} onClose={() => setOpen(false)}>
        <DialogTitle>Scrollable dialog</DialogTitle>
        {Array.from({ length: 20 }, (_, index) => (
          <p key={index} className="py-2">
            Dialog content {index + 1}
          </p>
        ))}
        <button type="button" onClick={() => setOpen(false)}>
          Close
        </button>
      </DialogFrame>
    </>
  );
}

const meta = {
  title: "Layout/Dialog scroll area",
  component: DialogScrollArea,
  parameters: { layout: "fullscreen" },
  args: { children: null },
  render: () => <ScrollableDialogExample />,
} satisfies Meta<typeof DialogScrollArea>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Scrollable: Story = {};
