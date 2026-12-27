import { useState, type ComponentProps } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { DK } from "country-flag-icons/react/3x2";
import { Ban, Flag, MoreHorizontal, Venus } from "lucide-react";
import { ProfileDialog } from "./ProfileDialog";

const portrait =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Ccircle cx='16' cy='16' r='16' fill='%23b3a5cc'/%3E%3Ccircle cx='16' cy='13' r='6' fill='%23f8f3ff'/%3E%3Cpath d='M5 30c1-8 21-8 22 0' fill='%23f8f3ff'/%3E%3C/svg%3E";

function ProfileExample(
  props: Omit<ComponentProps<typeof ProfileDialog>, "open" | "onClose">,
) {
  const [open, setOpen] = useState(true);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open profile
      </button>
      <ProfileDialog {...props} open={open} onClose={() => setOpen(false)} />
    </>
  );
}

const meta = {
  title: "People/Profile dialog",
  component: ProfileExample,
  parameters: { layout: "fullscreen" },
  args: {
    displayName: "Maya Jensen",
    avatarSrc: portrait,
    status: "Active now",
    presence: "online",
    age: 29,
    gender: "Woman",
    genderIcon: <Venus size={16} aria-hidden="true" />,
    countryFlag: <DK aria-hidden="true" />,
    profile: {
      about: "Always up for a good conversation.",
      country: "Denmark",
      languages: ["Danish", "English"],
      openTo: ["Chat", "Friendship"],
      interestedIn: ["Everyone"],
      sexualInterests: ["Flirting", "Cuddling"],
      hobbies: ["Music", "Coffee", "Travel"],
    },
  },
} satisfies Meta<typeof ProfileExample>;

export default meta;
type Story = StoryObj<typeof meta>;
export const FullProfile: Story = {};
export const IdentityOnly: Story = {
  args: { profile: undefined, status: undefined, presence: undefined },
};
export const EmptyProfile: Story = {
  args: {
    age: undefined,
    gender: undefined,
    genderIcon: undefined,
    countryFlag: undefined,
    profile: {
      about: "",
      country: "",
      languages: [],
      openTo: [],
      interestedIn: [],
      sexualInterests: [],
      hobbies: [],
    },
  },
};
export const Gallery: Story = {
  args: { gallery: [portrait] },
};
export const StatusBadges: Story = {
  args: {
    displayName: "A Longer Display Name",
    status: "Member",
    headerBadges: (
      <>
        <span className="inline-flex items-center gap-1 rounded bg-red-500/15 px-1.5 py-0.5 text-xs font-semibold text-red-300">
          <Ban size={12} aria-hidden="true" /> Blocked
        </span>
        <button
          type="button"
          className="inline-flex items-center gap-1 rounded bg-amber-500/15 px-1.5 py-0.5 text-xs font-semibold text-amber-300"
        >
          <Flag size={12} aria-hidden="true" /> Reported
        </button>
      </>
    ),
    headerActions: (
      <button
        type="button"
        aria-label="Profile actions"
        className="grid size-9 shrink-0 place-items-center rounded text-text-muted"
      >
        <MoreHorizontal size={16} aria-hidden="true" />
      </button>
    ),
  },
};
