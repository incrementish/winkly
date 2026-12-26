import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { SettingsDialog } from "./SettingsDialog";

function Example() {
  const [open, setOpen] = useState(true);
  return open ? (
    <SettingsDialog signedIn onClose={() => setOpen(false)} />
  ) : (
    <button type="button" onClick={() => setOpen(true)}>
      Open settings
    </button>
  );
}

const meta = {
  title: "People/Settings dialog",
  component: Example,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof Example>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
