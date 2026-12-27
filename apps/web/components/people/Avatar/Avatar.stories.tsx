import type { Meta, StoryObj } from "@storybook/react-vite";
import { Avatar } from "./Avatar";

const portrait =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Ccircle cx='16' cy='16' r='16' fill='%23b3a5cc'/%3E%3Ccircle cx='16' cy='13' r='6' fill='%23f8f3ff'/%3E%3Cpath d='M5 30c1-8 21-8 22 0' fill='%23f8f3ff'/%3E%3C/svg%3E";

const meta = {
  title: "People/Avatar",
  component: Avatar,
  args: {
    kind: "person",
    color: "lavender",
    src: portrait,
    presence: "online",
  },
} satisfies Meta<typeof Avatar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Online: Story = {};
export const Inactive: Story = { args: { presence: "inactive" } };
export const Offline: Story = { args: { presence: "offline" } };
export const Small: Story = { args: { small: true } };
export const Large: Story = {
  render: (args) => (
    <div className="[&_.avatar]:size-avatar-large">
      <Avatar {...args} />
    </div>
  ),
};
export const Moderator: Story = { args: { color: "moderator-avatar" } };
export const Room: Story = {
  args: { kind: "room", color: "lavender", theme: "casual" },
};
