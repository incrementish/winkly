import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { useState } from "react";
import { SearchField } from "./SearchField";

function SearchFieldPreview({
  initialValue,
  people = false,
}: {
  initialValue: string;
  people?: boolean;
}) {
  const [value, setValue] = useState(initialValue);
  return (
    <div className="w-80 bg-surface-base py-4">
      <SearchField
        label={people ? "Search people" : "Search chats"}
        value={value}
        onChange={setValue}
        type={people ? "search" : "text"}
      />
    </div>
  );
}

const meta = {
  title: "UI/Search field",
  component: SearchFieldPreview,
  render: (args) => <SearchFieldPreview key={args.initialValue} {...args} />,
  args: { initialValue: "" },
} satisfies Meta<typeof SearchFieldPreview>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {
  play: async ({ canvas, userEvent }) => {
    const input = canvas.getByRole("textbox");
    await userEvent.type(input, "Maya");
    await expect(input).toHaveValue("Maya");
    await userEvent.click(canvas.getByRole("button"));
    await expect(input).toHaveValue("");
    await expect(canvas.queryByRole("button")).not.toBeInTheDocument();
  },
};
export const WithQuery: Story = { args: { initialValue: "Maya" } };
export const People: Story = {
  args: { initialValue: "Alex", people: true },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button"));
    const input = canvas.getByRole("searchbox");
    await expect(input).toHaveValue("");
    await userEvent.type(input, "Maya");
    await expect(input).toHaveValue("Maya");
  },
};
