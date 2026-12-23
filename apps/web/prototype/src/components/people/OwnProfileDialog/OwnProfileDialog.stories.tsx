import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { OwnProfileDialog } from "./OwnProfileDialog";

function Example() {
  const [open, setOpen] = useState(true);
  return open ? (
    <OwnProfileDialog
      name="Alex"
      profile={{
        about: "Just here to chat.",
        country: "Denmark",
        languages: ["Danish", "English"],
        openTo: ["Chat", "Friendship"],
        interestedIn: ["Everyone"],
        sexualInterests: ["Flirting", "Cuddling"],
        hobbies: ["Music", "Coffee", "Travel"],
      }}
      images={[]}
      imageVersion={0}
      imageError="Local image storage is available in the prototype app."
      onImagesChanged={async () => {}}
      onSave={() => setOpen(false)}
      onClose={() => setOpen(false)}
    />
  ) : (
    <button type="button" onClick={() => setOpen(true)}>
      Open profile editor
    </button>
  );
}

const meta = {
  title: "People/Own profile editor",
  component: Example,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof Example>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
