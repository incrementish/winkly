import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Flame, Heart, Mars, NonBinary, UsersRound, Venus } from "lucide-react";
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

function RoomsOverviewExample() {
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
                      <RoomListItem
                        name={room}
                        fullName={`${title} · ${room}`}
                        description="A place for good conversations"
                        people={people}
                        onOpen={() => setSelected(`${title} · ${room}`)}
                      />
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
