import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  CHAT_PERSON_BUTTON_CLASS,
  ChatHeader,
} from "../../../src/components/chat/ChatHeader/ChatHeader";
import { AvatarIcon } from "../../../src/components/people/Avatar/Avatar";
import { IconButton } from "../../ui/IconButton/IconButton";
import { ChevronLeft, MoreHorizontal } from "lucide-react";

const meta = {
  title: "Chat/Live conversation header",
  component: ChatHeader,
  parameters: { layout: "fullscreen" },
  decorators: [
    (Story) => (
      <div className="w-150 max-w-full bg-surface-base pt-4">
        <Story />
      </div>
    ),
  ],
  args: {
    back: (
      <IconButton>
        <button type="button" aria-label="Back">
          <ChevronLeft size={21} />
        </button>
      </IconButton>
    ),
    person: (
      <button type="button" className={CHAT_PERSON_BUTTON_CLASS}>
        <AvatarIcon avatar="other" titled={false} />
        <span>Maya Jensen</span>
      </button>
    ),
    actions: (
      <IconButton>
        <button type="button" aria-label="Conversation actions">
          <MoreHorizontal size={21} />
        </button>
      </IconButton>
    ),
  },
} satisfies Meta<typeof ChatHeader>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Person: Story = {};
