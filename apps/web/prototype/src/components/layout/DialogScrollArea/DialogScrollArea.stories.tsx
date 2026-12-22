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
        <DialogTitle className="mt-3! text-section-title">
          Scrollable dialog
        </DialogTitle>
        {Array.from({ length: 20 }, (_, index) => (
          <p
            key={index}
            className="mt-2! mb-5! py-2 text-label text-text-muted"
          >
            Dialog content {index + 1}
          </p>
        ))}
        <button
          type="button"
          className="rounded-lg border-0 bg-surface-active px-section-inset py-2 text-white"
          onClick={() => setOpen(false)}
        >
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
