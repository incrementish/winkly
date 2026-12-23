import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { AccountControls } from "../../auth/AccountControls/AccountControls";
import { NotificationPopover } from "../../notifications/NotificationPopover/NotificationPopover";
import { SiteHeader } from "./SiteHeader";

function HeaderExample({
  initialSignedIn,
  guest,
}: {
  initialSignedIn: boolean;
  guest: boolean;
}) {
  const [signedIn, setSignedIn] = useState(initialSignedIn);
  const [sidebarHidden, setSidebarHidden] = useState(false);
  const [result, setResult] = useState("");
  return (
    <div className={`flex flex-col ${signedIn ? "" : "signed-out"}`}>
      <SiteHeader
        signedIn={signedIn}
        sidebarHidden={sidebarHidden}
        onToggleSidebar={() => setSidebarHidden((value) => !value)}
        onHome={() => setResult("Home")}
        onNavigate={(page) => setResult(page)}
        onSettings={() => setResult("Settings")}
        titles={{ terms: "Terms of use", privacy: "Privacy policy" }}
      >
        {signedIn && (
          <NotificationPopover count={0} hasNotifications={false}>
            {() => null}
          </NotificationPopover>
        )}
        <AccountControls
          signedIn={signedIn}
          displayName="Alex"
          isGuest={guest}
          onProfile={() => setResult(guest ? "Claim account" : "Your profile")}
          onSettings={() => setResult("Settings")}
          onNavigate={(page) => setResult(page)}
          titles={{ terms: "Terms of use", privacy: "Privacy policy" }}
          onSignOut={() => setSignedIn(false)}
          onSignIn={() => setSignedIn(true)}
          onSignUp={() => setSignedIn(true)}
        />
      </SiteHeader>
      {result && <p role="status">{result}</p>}
    </div>
  );
}

const meta = {
  title: "Layout/Site header",
  component: HeaderExample,
  parameters: { layout: "fullscreen" },
  args: { initialSignedIn: true, guest: false },
  render: (args) => (
    <HeaderExample key={`${args.initialSignedIn}-${args.guest}`} {...args} />
  ),
} satisfies Meta<typeof HeaderExample>;

export default meta;
type Story = StoryObj<typeof meta>;
export const SignedIn: Story = {};
export const Guest: Story = { args: { guest: true } };
export const SignedOut: Story = { args: { initialSignedIn: false } };
