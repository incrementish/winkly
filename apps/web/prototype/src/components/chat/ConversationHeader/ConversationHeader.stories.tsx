import { useLayoutEffect, useRef, useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { MoreHorizontal } from "lucide-react";
import { Avatar } from "../../people/Avatar/Avatar";
import { ActionMenu } from "../../ui/ActionMenu/ActionMenu";
import { MenuAction } from "../../ui/MenuAction/MenuAction";
import { MessageSearch } from "../MessageSearch/MessageSearch";
import { ConversationHeader } from "./ConversationHeader";

const portrait =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Ccircle cx='16' cy='16' r='16' fill='%23b3a5cc'/%3E%3Ccircle cx='16' cy='13' r='6' fill='%23f8f3ff'/%3E%3Cpath d='M5 30c1-8 21-8 22 0' fill='%23f8f3ff'/%3E%3C/svg%3E";

function HeaderExample({
  room,
  muted,
  favorite,
  noBack,
}: {
  room: boolean;
  muted: boolean;
  favorite: boolean;
  noBack?: boolean;
}) {
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState("");
  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchButtonRef = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (searching) searchInputRef.current?.focus();
  }, [searching]);
  return (
    <div className="w-150 max-w-full bg-surface-base">
      <ConversationHeader
        title={room ? "Casual" : "Maya Jensen"}
        roomTitle={room ? "Lounge" : undefined}
        roomTheme={room ? "casual" : undefined}
        personStatus={room ? undefined : "Active now"}
        favorite={favorite}
        muted={muted}
        blocked={false}
        reported={false}
        searching={searching}
        backToRoom={false}
        onBack={noBack ? undefined : () => {}}
        avatar={
          room ? (
            <Avatar kind="room" color="lavender" theme="casual" small />
          ) : (
            <Avatar
              kind="person"
              color="lavender"
              src={portrait}
              presence="online"
              small
            />
          )
        }
        search={
          <MessageSearch
            open={searching}
            name={room ? "Casual · Lounge" : "Maya Jensen"}
            value={query}
            onChange={setQuery}
            onOpen={() => setSearching(true)}
            onClose={() => {
              setSearching(false);
              setQuery("");
              requestAnimationFrame(() => searchButtonRef.current?.focus());
            }}
            onDismissEmpty={() => setSearching(false)}
            inputRef={searchInputRef}
            buttonRef={searchButtonRef}
          />
        }
        actions={
          <ActionMenu
            name={room ? "Casual · Lounge" : "Maya Jensen"}
            content={<MoreHorizontal size={21} />}
            iconButton
            alignEnd
          >
            <MenuAction>Example action</MenuAction>
          </ActionMenu>
        }
      />
    </div>
  );
}

const meta = {
  title: "Chat/Conversation header",
  component: HeaderExample,
  parameters: { layout: "fullscreen" },
  args: { room: false, muted: false, favorite: true },
} satisfies Meta<typeof HeaderExample>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Person: Story = {};
export const Room: Story = { args: { room: true } };
export const RoomWithoutBack: Story = { args: { room: true, noBack: true } };
export const Muted: Story = { args: { muted: true } };
export const Plain: Story = { args: { favorite: false } };
