import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, waitFor, within } from "storybook/test";
import { Menu, MenuButton, MenuItem, MenuItems } from "@headlessui/react";
import { useState, type ComponentProps } from "react";
import { Modal } from "./Modal";

function ModalExample(args: ComponentProps<typeof Modal>) {
  const [open, setOpen] = useState(false);
  const [backgroundClicks, setBackgroundClicks] = useState(0);
  return (
    <>
      <button
        type="button"
        data-testid="open-modal"
        onClick={() => setOpen(true)}
      >
        Open dialog
      </button>
      <button
        type="button"
        data-testid="background-action"
        onClick={() => setBackgroundClicks((count) => count + 1)}
      >
        Background action
      </button>
      <output data-testid="background-count">{backgroundClicks}</output>
      {open && (
        <Modal
          {...args}
          onClose={() => {
            setOpen(false);
            args.onClose();
          }}
        />
      )}
    </>
  );
}

function NestedExample() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        data-testid="open-inner"
        onClick={() => setOpen(true)}
      >
        Open nested dialog
      </button>
      {open && (
        <Modal title="Nested dialog" onClose={() => setOpen(false)}>
          <span data-testid="nested-content">Nested content</span>
        </Modal>
      )}
    </>
  );
}

const meta = {
  title: "Live UI/Modal",
  component: Modal,
  render: (args) => <ModalExample {...args} />,
  args: {
    title: "Example dialog",
    closable: true,
    children: "Dialog content",
    onClose: fn(),
  },
} satisfies Meta<typeof Modal>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Dismissal: Story = {
  play: async ({ canvas, canvasElement, userEvent, args }) => {
    const page = within(canvasElement.ownerDocument.body);
    for (const method of ["escape", "button", "outside"]) {
      await userEvent.click(canvas.getByTestId("open-modal"));
      const dialog = await page.findByRole("dialog");
      await waitFor(() => expect(dialog).toHaveFocus());
      if (method === "escape") await userEvent.keyboard("{Escape}");
      else if (method === "button")
        await userEvent.click(within(dialog).getByRole("button"));
      else await userEvent.click(dialog);
      await expect(dialog).toHaveAttribute("inert");
      await userEvent.click(canvas.getByTestId("background-action"));
      await waitFor(() => expect(dialog).not.toBeInTheDocument());
    }
    await expect(args.onClose).toHaveBeenCalledTimes(3);
    await expect(canvas.getByTestId("background-count")).toHaveTextContent("3");
  },
};

export const MenuDismissal: Story = {
  args: {
    closable: false,
    children: (
      <Menu>
        <MenuButton data-testid="open-menu">Actions</MenuButton>
        <MenuItems anchor="bottom end">
          <MenuItem>
            <button type="button">Action</button>
          </MenuItem>
        </MenuItems>
      </Menu>
    ),
  },
  play: async ({ canvas, canvasElement, userEvent, args }) => {
    const page = within(canvasElement.ownerDocument.body);
    await userEvent.click(canvas.getByTestId("open-modal"));
    const dialog = await page.findByRole("dialog");
    await userEvent.click(within(dialog).getByTestId("open-menu"));
    await expect(await page.findByRole("menu")).toBeVisible();
    await userEvent.keyboard("{Escape}");
    await expect(page.queryByRole("menu")).not.toBeInTheDocument();
    await expect(args.onClose).not.toHaveBeenCalled();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(args.onClose).toHaveBeenCalledOnce());
  },
};

export const NestedDismissal: Story = {
  args: { closable: false, children: <NestedExample /> },
  play: async ({ canvas, canvasElement, userEvent, args }) => {
    const page = within(canvasElement.ownerDocument.body);
    await userEvent.click(canvas.getByTestId("open-modal"));
    const outer = await page.findByRole("dialog");
    await userEvent.click(within(outer).getByTestId("open-inner"));
    const inner = (await page.findByTestId("nested-content")).closest(
      '[role="dialog"]',
    );
    await expect(inner).toBeVisible();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(inner).not.toBeInTheDocument());
    await waitFor(() => expect(outer).toBeVisible());
    await expect(args.onClose).not.toHaveBeenCalled();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(args.onClose).toHaveBeenCalledOnce());
  },
};
