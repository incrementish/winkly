import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { SidebarContent } from "./SidebarContent";
import { SearchField } from "../../ui/SearchField/SearchField";

function SidebarExample({ compact }: { compact: boolean }) {
  const [query, setQuery] = useState("");
  return (
    <div
      className={`flex w-80 flex-col bg-surface-sidebar-preview ${compact ? "h-52" : "h-[480px]"}`}
    >
      <SidebarContent
        controls={
          <SearchField label="Search chats" value={query} onChange={setQuery} />
        }
      >
        {Array.from({ length: 15 }, (_, index) => (
          <div key={index} className="px-3 py-3">
            Conversation {index + 1}
          </div>
        ))}
      </SidebarContent>
    </div>
  );
}

const meta = {
  title: "Layout/Sidebar content",
  component: SidebarExample,
  args: { compact: false },
} satisfies Meta<typeof SidebarExample>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Standard: Story = {};
export const Compact: Story = { args: { compact: true } };
