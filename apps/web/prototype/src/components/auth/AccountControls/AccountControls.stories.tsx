import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { AccountControls } from "./AccountControls";

function AccountExample({
  guest,
  signedIn,
}: {
  guest: boolean;
  signedIn: boolean;
}) {
  const [result, setResult] = useState("");
  return (
    <div className="flex items-center justify-end gap-3 p-6">
      {result && <span role="status">{result}</span>}
      <AccountControls
        signedIn={signedIn}
        displayName="Alex"
        isGuest={guest}
        onProfile={() => setResult(guest ? "Claim account" : "Your profile")}
        onSettings={() => setResult("Settings")}
        onNavigate={(page) => setResult(page)}
        titles={{ terms: "Terms of use", privacy: "Privacy policy" }}
        onSignOut={() => setResult("Log out")}
        onSignIn={() => setResult("Sign in")}
        onSignUp={() => setResult("Sign up")}
      />
    </div>
  );
}

const meta = {
  title: "Auth/Account controls",
  component: AccountExample,
  args: { guest: false, signedIn: true },
} satisfies Meta<typeof AccountExample>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Member: Story = {};
export const Guest: Story = { args: { guest: true } };
export const SignedOut: Story = { args: { signedIn: false } };
