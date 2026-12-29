import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, waitFor, within } from "storybook/test";
import { BellOff, MoreHorizontal, Star } from "lucide-react";
import { ActionMenu } from "./ActionMenu";
import { MenuAction } from "../MenuAction/MenuAction";

const onMute = fn();

const meta = {
  title: "UI/Action menu",
  component: ActionMenu,
  args: {
    name: "Maya Jensen",
    content: <MoreHorizontal size={20} aria-hidden="true" />,
    buttonClassName:
      "grid size-10 place-items-center rounded-full border-0 bg-surface-hover text-white",
    children: (
      <>
        <MenuAction icon={<Star size={18} aria-hidden="true" />}>
          Add favorite
        </MenuAction>
        <MenuAction
          icon={<BellOff size={18} aria-hidden="true" />}
          onClick={onMute}
        >
          Turn off notifications
        </MenuAction>
      </>
    ),
  },
} satisfies Meta<typeof ActionMenu>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    const page = within(canvasElement.ownerDocument.body);
    const trigger = canvas.getByRole("button");
    trigger.focus();
    await userEvent.keyboard("{Enter}");
    await expect(await page.findByRole("menu")).toBeVisible();
    await userEvent.keyboard("{ArrowDown}{Enter}");
    await expect(onMute).toHaveBeenCalledOnce();
    await waitFor(() =>
      expect(page.queryByRole("menu")).not.toBeInTheDocument(),
    );
    await waitFor(() => expect(trigger).toHaveFocus());
    await userEvent.keyboard("{Enter}{Escape}");
    await waitFor(() =>
      expect(page.queryByRole("menu")).not.toBeInTheDocument(),
    );
    await waitFor(() => expect(trigger).toHaveFocus());
  },
};
export const AlignEnd: Story = { args: { alignEnd: true } };
