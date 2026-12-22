import { Menu, MenuButton, MenuItem, MenuItems } from "@headlessui/react";
import {
  LogIn,
  LogOut,
  Settings,
  UserRound,
  UserRoundPlus,
} from "lucide-react";
import { ScrollArea } from "../../layout/ScrollArea/ScrollArea";
import { menuPanelClassName } from "../../ui/ActionMenu/ActionMenu";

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
      <MenuButton
        className="header-control header-profile"
        aria-label="Profile"
      >
        {displayName.slice(0, 1).toUpperCase()}
      </MenuButton>
      <MenuItems
        as={ScrollArea}
        anchor="bottom end"
        className={`${menuPanelClassName} profile-menu`}
      >
        <MenuItem>
          <button type="button" onClick={onProfile}>
            {isGuest ? (
              <LogIn size={18} aria-hidden="true" />
            ) : (
              <UserRound size={18} aria-hidden="true" />
            )}
            {isGuest ? "Claim account" : "Your profile"}
          </button>
        </MenuItem>
        <MenuItem>
          <button type="button">
            <Settings size={18} aria-hidden="true" />
            Settings
          </button>
        </MenuItem>
        <MenuItem>
          <button type="button" onClick={onSignOut}>
            <LogOut size={18} aria-hidden="true" />
            Log out
          </button>
        </MenuItem>
      </MenuItems>
    </Menu>
  ) : (
    <>
      <button
        type="button"
        className="header-control header-auth-button header-sign-up"
        onClick={onSignUp}
      >
        <UserRoundPlus size={20} aria-hidden="true" />
        Sign up
      </button>
      <button
        type="button"
        className="header-control header-auth-button"
        onClick={onSignIn}
      >
        <LogIn size={20} aria-hidden="true" />
        Sign in
      </button>
    </>
  );
}
