import { useState, type ComponentProps } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { DK } from "country-flag-icons/react/3x2";
import { MoreHorizontal, Venus } from "lucide-react";
import { ProfileDialog } from "./ProfileDialog";
import { DIALOG_CONTROL_CLASS } from "../../layout/DialogFrame/DialogFrame";
import { MutedTag, SafetyTags } from "../PersonTags/PersonTags";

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
        <MutedTag />
        <SafetyTags blocked reported />
      </>
    ),
    headerActions: (
      <button
        type="button"
        aria-label="Profile actions"
        className={DIALOG_CONTROL_CLASS}
      >
        <MoreHorizontal size={20} aria-hidden="true" />
      </button>
    ),
  },
};
