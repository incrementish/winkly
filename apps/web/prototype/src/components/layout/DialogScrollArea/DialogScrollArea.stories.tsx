import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  Dialog,
  DialogBackdrop,
  DialogPanel,
  DialogTitle,
} from "@headlessui/react";
import { DialogScrollArea } from "./DialogScrollArea";

function ScrollableDialogExample() {
  const [open, setOpen] = useState(true);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open dialog
      </button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        className="profile-dialog"
      >
        <DialogBackdrop className="profile-backdrop" />
        <DialogScrollArea>
          <DialogPanel className="profile-panel">
            <DialogTitle>Scrollable dialog</DialogTitle>
            {Array.from({ length: 20 }, (_, index) => (
              <p key={index} className="py-2">
                Dialog content {index + 1}
              </p>
            ))}
            <button type="button" onClick={() => setOpen(false)}>
              Close
            </button>
          </DialogPanel>
        </DialogScrollArea>
      </Dialog>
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
