import { Menu, MenuButton } from "@headlessui/react";
import {
  LogIn,
  LogOut,
  Settings,
  UserRound,
  UserRoundPlus,
} from "lucide-react";
import { MenuPanel } from "../../ui/MenuPanel/MenuPanel";
import { MenuAction } from "../../ui/MenuAction/MenuAction";
import { HeaderControl } from "../../layout/HeaderControl/HeaderControl";

export function AccountControls({
  signedIn,
  displayName,
  isGuest,
  onProfile,
  onSignOut,
  onSignIn,
  onSignUp,
}: {
  signedIn: boolean;
  displayName: string;
  isGuest: boolean;
  onProfile: () => void;
  onSignOut: () => void;
  onSignIn: () => void;
  onSignUp: () => void;
}) {
  return signedIn ? (
    <Menu>
      <HeaderControl variant="profile">
        <MenuButton aria-label="Profile">
          {displayName.slice(0, 1).toUpperCase()}
        </MenuButton>
      </HeaderControl>
      <MenuPanel anchor="bottom end">
        <MenuAction
          icon={
            isGuest ? (
              <LogIn size={18} aria-hidden="true" />
            ) : (
              <UserRound size={18} aria-hidden="true" />
            )
          }
          onClick={onProfile}
        >
          {isGuest ? "Claim account" : "Your profile"}
        </MenuAction>
        <MenuAction icon={<Settings size={18} aria-hidden="true" />}>
          Settings
        </MenuAction>
        <MenuAction
          icon={<LogOut size={18} aria-hidden="true" />}
          onClick={onSignOut}
        >
          Log out
        </MenuAction>
      </MenuPanel>
    </Menu>
  ) : (
    <>
      <HeaderControl variant="signup">
        <button type="button" onClick={onSignUp}>
          <UserRoundPlus size={20} aria-hidden="true" />
          Sign up
        </button>
      </HeaderControl>
      <HeaderControl variant="auth">
        <button type="button" onClick={onSignIn}>
          <LogIn size={20} aria-hidden="true" />
          Sign in
        </button>
      </HeaderControl>
    </>
  );
}
