import { useState, type ComponentProps } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { SignInDialog } from "./SignInDialog";

function SignInExample(
  props: Pick<
    ComponentProps<typeof SignInDialog>,
    "initialView" | "room" | "claimName"
  >,
) {
  const [open, setOpen] = useState(true);
  const [result, setResult] = useState("");
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open sign-in
      </button>
      {result && <p role="status">{result}</p>}
      {open && (
        <SignInDialog
          {...props}
          onClose={() => setOpen(false)}
          onSignIn={(name) => {
            setResult(name ? `Joined as ${name}` : "Signed in");
            setOpen(false);
          }}
          onLegal={(page) => {
            setResult(`Open ${page}`);
            setOpen(false);
          }}
        />
      )}
    </>
  );
}

const meta = {
  title: "Auth/Sign-in dialog",
  component: SignInExample,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof SignInExample>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Options: Story = {};
export const SignUp: Story = { args: { initialView: "signup" } };
export const JoinRoom: Story = { args: { room: { name: "Casual · Lounge" } } };
export const ClaimGuest: Story = { args: { claimName: "Alex" } };
