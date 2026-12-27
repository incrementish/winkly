import type { Meta, StoryObj } from "@storybook/react-vite";
import { FavoriteTag, MutedTag, SafetyTags } from "./PersonTags";

function PersonTags({
  favorite,
  muted,
  blocked,
  reported,
}: {
  favorite: boolean;
  muted: boolean;
  blocked: boolean;
  reported: boolean;
}) {
  return (
    <span className="inline-flex items-center gap-2">
      {favorite && <FavoriteTag />}
      {muted && <MutedTag />}
      <SafetyTags blocked={blocked} reported={reported} />
    </span>
  );
}

const meta = {
  title: "People/Status tags",
  component: PersonTags,
  args: { favorite: false, muted: false, blocked: false, reported: false },
} satisfies Meta<typeof PersonTags>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Favorite: Story = { args: { favorite: true } };
export const Muted: Story = { args: { muted: true } };
export const Blocked: Story = { args: { blocked: true } };
export const Reported: Story = { args: { blocked: true, reported: true } };
