import type { Meta, StoryObj } from "@storybook/react-vite";
import { RoomListItem } from "./RoomListItem";

const meta = {
  title: "Rooms/Room list item",
  component: RoomListItem,
  args: {
    name: "Lounge",
    fullName: "Casual · Lounge",
    description: "A place for good conversations",
    people: 42,
    onOpen: () => {},
  },
  decorators: [
    (Story) => (
      <div
        className="w-[320px] rounded-lg bg-surface-raised p-1.5"
        data-room-theme="casual"
      >
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof RoomListItem>;

export default meta;
type Story = StoryObj<typeof meta>;

export const JoinRoom: Story = {};
export const JoinedFavorite: Story = { args: { joined: true, favorite: true } };
export const LongName: Story = {
  args: {
    name: "A room name that is long enough to need truncation",
    fullName: "Casual · A room name that is long enough to need truncation",
  },
};
