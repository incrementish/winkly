import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn } from "storybook/test";
import { useState, type ComponentProps } from "react";
import { Button } from "./Button";

function LoadingExample(args: ComponentProps<typeof Button>) {
  const [loading, setLoading] = useState(true);
  return (
    <>
      <Button {...args} loading={loading} data-testid="action" />
      <button type="button" onClick={() => setLoading(false)}>
        Finish request
      </button>
    </>
  );
}

const meta = {
  title: "Live UI/Button",
  component: Button,
  args: { children: "Continue", onClick: fn() },
} satisfies Meta<typeof Button>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Loading: Story = {
  render: (args) => <LoadingExample {...args} />,
  play: async ({ canvas, userEvent, args }) => {
    const action = canvas.getByTestId("action");
    await expect(action).toBeDisabled();
    await expect(action).toHaveAttribute("aria-busy", "true");
    await userEvent.click(action);
    await expect(args.onClick).not.toHaveBeenCalled();
    await userEvent.click(
      canvas.getByRole("button", { name: "Finish request" }),
    );
    await userEvent.click(action);
    await expect(args.onClick).toHaveBeenCalledOnce();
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
