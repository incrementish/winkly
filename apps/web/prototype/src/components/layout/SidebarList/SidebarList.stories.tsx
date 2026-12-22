import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { MoreHorizontal } from "lucide-react";
import { Avatar } from "../../people/Avatar/Avatar";
import { ActionMenu } from "../../ui/ActionMenu/ActionMenu";
import { MenuAction } from "../../ui/MenuAction/MenuAction";
import { SidebarListItem } from "../SidebarListItem/SidebarListItem";
import { SidebarList } from "./SidebarList";

const portrait =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Ccircle cx='16' cy='16' r='16' fill='%23b3a5cc'/%3E%3Ccircle cx='16' cy='13' r='6' fill='%23f8f3ff'/%3E%3Cpath d='M5 30c1-8 21-8 22 0' fill='%23f8f3ff'/%3E%3C/svg%3E";
const people = [
  { id: "maya", name: "Maya Jensen", summary: "Looking forward to it!" },
  { id: "jules", name: "Jules", summary: "See you soon." },
  { id: "nora", name: "Nora Hansen", summary: "Thanks for sharing." },
];

function SidebarListExample({ kind }: { kind: "chat" | "member" }) {
  const [focused, setFocused] = useState<string | null>(null);
  return (
    <div className="w-80 bg-surface-base p-2">
      <SidebarList
        kind={kind}
        label={kind === "chat" ? "Chat list" : "Room member list"}
        onFocusedChange={setFocused}
      >
        {people.map((person, index) => (
          <SidebarListItem
            key={person.id}
            id={person.id}
            kind={kind}
            name={person.name}
            summary={person.summary}
            status="Active now"
            tabIndex={(focused ?? people[0]?.id) === person.id ? 0 : -1}
            avatar={
              <Avatar
                kind="person"
                color={index === 0 ? "peach" : "lavender"}
                src={portrait}
                presence="online"
              />
            }
            onOpen={() => {}}
            actions={
              <ActionMenu
                name={person.name}
                content={<MoreHorizontal size={20} aria-hidden="true" />}
                listButton
                tabIndex={-1}
              >
                <MenuAction>View profile</MenuAction>
              </ActionMenu>
            }
          />
        ))}
      </SidebarList>
    </div>
  );
}

const meta = {
  title: "Layout/Sidebar list",
  component: SidebarListExample,
  args: { kind: "chat" },
} satisfies Meta<typeof SidebarListExample>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Chats: Story = {};
export const Members: Story = { args: { kind: "member" } };
