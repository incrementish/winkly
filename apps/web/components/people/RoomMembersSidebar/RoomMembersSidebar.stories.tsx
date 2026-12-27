import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  SidebarList,
  SidebarListEmpty,
} from "../../layout/SidebarList/SidebarList";
import { SidebarListItem } from "../../layout/SidebarListItem/SidebarListItem";
import {
  allMemberCategories,
  MemberFilters,
  memberCategoryIcons,
  type MemberCategory,
} from "../MemberFilters/MemberFilters";
import { RoomMembersSidebar } from "./RoomMembersSidebar";
import { MessageAvatar } from "../Avatar/MessageAvatar";
import { MemberCategoryLabel } from "../MemberCategoryLabel/MemberCategoryLabel";
import { ConversationLayout } from "../../layout/Conversation/Conversation";

const members: {
  id: string;
  name: string;
  category: MemberCategory;
  age: number;
}[] = [
  { id: "maya", name: "Maya Jensen", category: "Woman", age: 28 },
  { id: "avery", name: "Avery Taylor", category: "Other", age: 25 },
  { id: "morgan", name: "Morgan Lee", category: "Moderators", age: 41 },
];

function SidebarExample({
  initiallyOpen,
  initiallyEmpty,
}: {
  initiallyOpen: boolean;
  initiallyEmpty: boolean;
}) {
  const [open, setOpen] = useState(initiallyOpen);
  const [categories, setCategories] = useState<MemberCategory[]>(
    initiallyEmpty ? [] : allMemberCategories,
  );
  const [age, setAge] = useState<[number, number]>([18, 78]);
  const [focused, setFocused] = useState<string | null>(null);
  const visible = members.filter(
    (member) =>
      categories.includes(member.category) &&
      member.age >= age[0] &&
      member.age <= age[1],
  );
  const stopId = visible.some((member) => member.id === focused)
    ? focused
    : visible[0]?.id;
  return (
    <div>
      <button
        type="button"
        aria-controls="room-members-sidebar"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        Toggle room members
      </button>
      <ConversationLayout>
        <div className={`show-chat h-125 ${open ? "show-room-members" : ""}`}>
          <RoomMembersSidebar
            open={open}
            theme="casual"
            filters={
              <MemberFilters
                selectedCategories={categories}
                onCategoriesChange={setCategories}
                ageRange={age}
                onAgeRangeChange={setAge}
              />
            }
          >
            <SidebarList
              kind="member"
              label="Room member list"
              onFocusedChange={setFocused}
            >
              {visible.map((member) => {
                const Icon = memberCategoryIcons[member.category];
                return (
                  <SidebarListItem
                    key={member.id}
                    id={member.id}
                    kind="member"
                    name={member.name}
                    status="Active now"
                    moderator={member.category === "Moderators"}
                    tabIndex={member.id === stopId ? 0 : -1}
                    avatar={<MessageAvatar>{member.name[0]}</MessageAvatar>}
                    summary={
                      <MemberCategoryLabel>
                        <Icon size={15} aria-hidden="true" />
                        {member.category === "Moderators"
                          ? "Moderator"
                          : member.category}{" "}
                        · {member.age}
                      </MemberCategoryLabel>
                    }
                    onOpen={() => {}}
                  />
                );
              })}
              {visible.length === 0 && (
                <SidebarListEmpty>
                  No people match these filters.
                </SidebarListEmpty>
              )}
            </SidebarList>
          </RoomMembersSidebar>
        </div>
      </ConversationLayout>
    </div>
  );
}

const meta = {
  title: "People/Room members sidebar",
  component: SidebarExample,
  parameters: { layout: "fullscreen" },
  args: { initiallyOpen: true, initiallyEmpty: false },
  render: (args) => (
    <SidebarExample
      key={`${args.initiallyOpen}-${args.initiallyEmpty}`}
      {...args}
    />
  ),
} satisfies Meta<typeof SidebarExample>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Open: Story = {};
export const Empty: Story = { args: { initiallyEmpty: true } };
export const Closed: Story = { args: { initiallyOpen: false } };
