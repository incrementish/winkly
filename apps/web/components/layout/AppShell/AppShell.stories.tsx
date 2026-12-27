import type { Meta, StoryObj } from "@storybook/react-vite";
import { AppShell } from "./AppShell";

const meta = {
  title: "Layout/App shell",
  component: AppShell,
  parameters: { layout: "fullscreen" },
  args: {
    signedIn: true,
    children: (
      <>
        <header className="shrink-0 border-b border-solid border-border-shell bg-surface-raised p-4">
          Header
        </header>
        <main className="flex-1 p-4">App content</main>
      </>
    ),
  },
} satisfies Meta<typeof AppShell>;

export default meta;
type Story = StoryObj<typeof meta>;

export const SignedIn: Story = {};
export const SignedOut: Story = { args: { signedIn: false } };
