import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn } from "storybook/test";
import { I18nextProvider } from "react-i18next";
import i18n from "../../../i18n";
import { Field } from "./Field";

const onSubmit = fn((event: React.SubmitEvent) => event.preventDefault());
const meta = {
  title: "Live UI/Field",
  component: Field,
  decorators: [
    (Story) => (
      <I18nextProvider i18n={i18n}>
        <Story />
      </I18nextProvider>
    ),
  ],
  args: { id: "example-field", label: "Nickname" },
} satisfies Meta<typeof Field>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Password: Story = {
  args: { type: "password", label: "Password", autoComplete: "new-password" },
  render: (args) => (
    <form onSubmit={onSubmit}>
      <Field {...args} />
    </form>
  ),
  play: async ({ canvas, userEvent, args }) => {
    const input = canvas.getByLabelText(args.label);
    const reveal = canvas.getByRole("button");
    await userEvent.type(input, "sample-password");
    await userEvent.click(reveal);
    await expect(input).toHaveAttribute("type", "text");
    await expect(input).toHaveAttribute("autocomplete", args.autoComplete);
    await expect(input).toHaveValue("sample-password");
    await expect(input).toHaveFocus();
    await expect(reveal).toHaveAttribute("aria-pressed", "true");
    await userEvent.keyboard("{Tab}{Enter}");
    await expect(input).toHaveAttribute("type", "password");
    await expect(input).toHaveValue("sample-password");
    await expect(onSubmit).not.toHaveBeenCalled();
  },
};

export const DisabledPassword: Story = {
  args: { type: "password", disabled: true },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("button")).toBeDisabled();
  },
};

export const ProfilePassword: Story = {
  ...Password,
  args: { ...Password.args, appearance: "profile" },
};

export const Invalid: Story = {
  args: { hint: "Choose a nickname", invalid: true },
  play: async ({ canvas, args }) => {
    const input = canvas.getByRole("textbox");
    await expect(input).toHaveAccessibleName(args.label);
    await expect(input).toHaveAccessibleDescription(args.hint);
    await expect(input).toHaveAttribute("aria-invalid", "true");
  },
};

export const WithoutHint: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("textbox")).not.toHaveAttribute(
      "aria-describedby",
    );
    await expect(canvas.queryByRole("button")).not.toBeInTheDocument();
  },
};
