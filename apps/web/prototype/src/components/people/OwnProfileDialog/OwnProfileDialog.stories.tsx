import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { NonBinary } from "lucide-react";
import { OwnProfileEditor } from "./OwnProfileDialog";
import { ProfileDialog } from "../ProfileDialog/ProfileDialog";

function Example() {
  const [open, setOpen] = useState(true);
  return open ? (
    <ProfileDialog
      open
      onClose={() => setOpen(false)}
      editor={
        <OwnProfileEditor
          name="Alex"
          avatarSrc="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Ccircle cx='16' cy='16' r='16' fill='%23b3a5cc'/%3E%3Ccircle cx='16' cy='13' r='6' fill='%23f8f3ff'/%3E%3Cpath d='M5 30c1-8 21-8 22 0' fill='%23f8f3ff'/%3E%3C/svg%3E"
          age={29}
          gender="Non-binary"
          genderIcon={<NonBinary size={16} aria-hidden="true" />}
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
      }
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
