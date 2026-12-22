import { useLayoutEffect, useRef, useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { MessageSearch } from "./MessageSearch";

function SearchExample({ initialOpen }: { initialOpen: boolean }) {
  const [open, setOpen] = useState(initialOpen);
  const [value, setValue] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);
  function close() {
    setOpen(false);
    setValue("");
    requestAnimationFrame(() => buttonRef.current?.focus());
  }
  return (
    <div className="flex w-[480px] max-w-full items-center justify-end bg-surface-base p-4">
      <MessageSearch
        open={open}
        name="Maya Jensen"
        value={value}
        onChange={setValue}
        onOpen={() => setOpen(true)}
        onClose={close}
        onDismissEmpty={() => setOpen(false)}
        inputRef={inputRef}
        buttonRef={buttonRef}
      />
    </div>
  );
}

const meta = {
  title: "Chat/Message search",
  component: SearchExample,
  args: { initialOpen: false },
  render: (args) => <SearchExample key={String(args.initialOpen)} {...args} />,
} satisfies Meta<typeof SearchExample>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Closed: Story = {};
export const Open: Story = { args: { initialOpen: true } };
