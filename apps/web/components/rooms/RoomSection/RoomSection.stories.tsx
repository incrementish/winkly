import type { Meta, StoryObj } from "@storybook/react-vite";
import { MessagesSquare } from "lucide-react";
import { RoomListItem } from "../RoomListItem/RoomListItem";
import { RoomSection } from "./RoomSection";

const meta = {
  title: "Rooms/Room section",
  component: RoomSection,
  args: {
    title: "Casual",
    description: "Relaxed chats about anything and everything.",
    theme: "casual",
    icon: <MessagesSquare size={20} aria-hidden="true" />,
    children: (
      <div className="p-1.5">
        <RoomListItem
          name="Lounge"
          fullName="Casual · Lounge"
          description="A place for good conversations"
          people={42}
          joined
          onOpen={() => {}}
        />
      </div>
    ),
  },
  decorators: [
    (Story) => (
      <div className="w-90 max-w-full">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof RoomSection>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Casual: Story = {};
export const Dating: Story = { args: { title: "Dating", theme: "dating" } };
export const Men: Story = { args: { title: "Men", theme: "men" } };
export const NestedHeading: Story = { args: { headingLevel: "h3" } };
