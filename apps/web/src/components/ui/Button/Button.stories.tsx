import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn } from "storybook/test";
import { Button } from "./Button";

const meta = {
  title: "Live UI/Button",
  component: Button,
  args: { children: "Continue", onClick: fn() },
} satisfies Meta<typeof Button>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Loading: Story = {
  args: { loading: true },
  play: async ({ canvas, userEvent, args }) => {
    const action = canvas.getByRole("button", { name: "Continue" });
    await expect(action).toBeDisabled();
    await expect(action).toHaveAttribute("aria-busy", "true");
    await userEvent.click(action);
    await expect(args.onClick).not.toHaveBeenCalled();
  },
};

export const FormActions: Story = {
  args: { onClick: fn((event) => event.preventDefault()) },
  render: (args) => (
    <form onSubmit={args.onClick}>
      <Button data-testid="plain-action">Plain action</Button>
      <Button type="submit" data-testid="submit-action">
        Submit
      </Button>
    </form>
  ),
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(canvas.getByTestId("plain-action"));
    await expect(args.onClick).not.toHaveBeenCalled();
    await userEvent.click(canvas.getByTestId("submit-action"));
    await expect(args.onClick).toHaveBeenCalledOnce();
  },
};
