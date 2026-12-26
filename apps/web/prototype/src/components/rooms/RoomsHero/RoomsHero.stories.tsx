import type { Meta, StoryObj } from "@storybook/react-vite";
import { Flame, Heart, Mars, NonBinary, UsersRound, Venus } from "lucide-react";
import { RoomsHero } from "./RoomsHero";

const meta = {
  title: "Rooms/Rooms hero",
  component: RoomsHero,
  parameters: { layout: "fullscreen" },
  args: {
    icons: [
      { id: "casual", theme: "casual", icon: UsersRound },
      { id: "dating", theme: "dating", icon: Heart },
      { id: "naughty", theme: "naughty", icon: Flame },
      { id: "men", theme: "men", icon: Mars },
      { id: "women", theme: "women", icon: Venus },
      { id: "trans", theme: "trans", icon: NonBinary },
    ],
  },
} satisfies Meta<typeof RoomsHero>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const NestedHeading: Story = {
  args: { headingLevel: "h2", title: "Good conversations start with a hello" },
};
