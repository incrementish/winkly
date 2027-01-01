import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Flame, Heart, Mars, NonBinary, UsersRound, Venus } from "lucide-react";
import { expect, waitFor, within } from "storybook/test";
import { RoomListItem } from "../RoomListItem/RoomListItem";
import { RoomSection } from "../RoomSection/RoomSection";
import { RoomsHero } from "../RoomsHero/RoomsHero";
import { RoomsOverview } from "./RoomsOverview";
import { AppLayout } from "../../layout/AppShell/AppShell";
import { ConversationLayout } from "../../layout/Conversation/Conversation";

const sections = [
  {
    title: "Casual",
    theme: "casual",
    icon: UsersRound,
    room: "Lounge",
    people: 42,
  },
  {
    title: "Dating",
    theme: "dating",
    icon: Heart,
    room: "Introductions",
    people: 21,
  },
  { title: "Naughty", theme: "naughty", icon: Flame, room: "Chat", people: 18 },
  { title: "Men", theme: "men", icon: Mars, room: "Lounge", people: 15 },
  { title: "Women", theme: "women", icon: Venus, room: "Lounge", people: 12 },
  {
    title: "Trans",
    theme: "trans",
    icon: NonBinary,
    room: "Lounge",
    people: 9,
  },
];

function RoomsOverviewExample({ longList = false }: { longList?: boolean }) {
  const [selected, setSelected] = useState("");
  return (
    <>
      {selected && <p role="status">Selected {selected}</p>}
      <AppLayout>
        <div className="show-chat h-175">
          <ConversationLayout>
            <div>
              <RoomsOverview
                onNavigate={(page) => setSelected(page)}
                hero={
                  <RoomsHero
                    icons={sections.map(({ theme, icon }) => ({
                      id: theme,
                      theme,
                      icon,
                    }))}
                  />
                }
              >
                {sections.map(({ title, theme, icon: Icon, room, people }) => (
                  <RoomSection
                    key={theme}
                    title={title}
                    theme={theme}
                    description="Meet people and start a conversation."
                    icon={<Icon size={20} aria-hidden="true" />}
                  >
                    <div className="p-1.5">
                      {Array.from(
                        { length: longList && theme === "casual" ? 20 : 1 },
                        (_, index) => {
                          const name =
                            longList && theme === "casual"
                              ? `${room} ${index + 1}`
                              : room;
                          return (
                            <RoomListItem
                              key={name}
                              name={name}
                              fullName={`${title} · ${name}`}
                              description="A place for good conversations"
                              people={people}
                              onOpen={() => setSelected(`${title} · ${name}`)}
                            />
                          );
                        },
                      )}
                    </div>
                  </RoomSection>
                ))}
              </RoomsOverview>
            </div>
          </ConversationLayout>
        </div>
      </AppLayout>
    </>
  );
}

const meta = {
  title: "Rooms/Rooms overview",
  component: RoomsOverviewExample,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof RoomsOverviewExample>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const LongRoomList: Story = {
  args: { longList: true },
  play: async ({ canvasElement, userEvent }) => {
    const toolbar = within(canvasElement).getByRole("toolbar", {
      name: "Casual",
    });
    const first = within(toolbar).getByRole("button", {
      name: /Casual · Lounge 1\b/,
    });
    const last = within(toolbar).getByRole("button", {
      name: /Casual · Lounge 20\b/,
    });
    const viewport = toolbar.closest<HTMLElement>(
      "[data-overlayscrollbars-viewport]",
    );
    if (!viewport) throw new Error("Lobby scroll viewport not found");
    await expect(last.closest("[data-overlayscrollbars-viewport]")).toBe(
      viewport,
    );
    await expect(viewport.scrollHeight).toBeGreaterThan(viewport.clientHeight);
    first.focus();
    await userEvent.keyboard("{End}");
    await expect(last).toHaveFocus();
    await waitFor(() => expect(viewport.scrollTop).toBeGreaterThan(0));
    const lastBox = last.getBoundingClientRect();
    const viewportBox = viewport.getBoundingClientRect();
    await expect(lastBox.bottom).toBeLessThanOrEqual(viewportBox.bottom);
  },
};
