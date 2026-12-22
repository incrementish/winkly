import type { Meta, StoryObj } from "@storybook/react-vite";
import { useMemo } from "react";
import { PrototypeApp } from "./PrototypeApp";
import { createMemoryNavigation } from "./prototypeNavigation";

function AppScreen({ path, signedIn }: { path: string; signedIn: boolean }) {
  const navigation = useMemo(() => createMemoryNavigation(path), [path]);
  return (
    <PrototypeApp
      key={`${path}-${signedIn}`}
      navigation={navigation}
      initialSignedIn={signedIn}
      persistSession={false}
    />
  );
}

const meta = {
  title: "Screens/Prototype",
  component: AppScreen,
  parameters: { layout: "fullscreen" },
  args: { path: "/", signedIn: true },
} satisfies Meta<typeof AppScreen>;

export default meta;
type Story = StoryObj<typeof meta>;

export const RoomDiscovery: Story = {};
export const SignedOut: Story = { args: { signedIn: false } };
export const Lounge: Story = { args: { path: "/rooms/lounge" } };
export const RoomMembers: Story = {
  args: { path: "/rooms/lounge/people" },
};
export const Creative: Story = { args: { path: "/rooms/creative" } };
export const PrivateChat: Story = {
  args: { path: "/messages/4g8m2x9c" },
};
export const MessageRequest: Story = {
  args: { path: "/messages/k3v6a9d2" },
};
export const Terms: Story = { args: { path: "/terms" } };
export const Privacy: Story = { args: { path: "/privacy" } };
