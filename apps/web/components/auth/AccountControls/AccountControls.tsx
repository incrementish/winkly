import { Menu, MenuButton } from "@headlessui/react";
import {
  LogIn,
  LogOut,
  Settings,
  UserRound,
  UserRoundPlus,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { MenuPanel } from "../../ui/MenuPanel/MenuPanel";
import { MenuAction } from "../../ui/MenuAction/MenuAction";
import { HeaderControl } from "../../layout/HeaderControl/HeaderControl";

export function AccountControls({
  signedIn,
  displayName,
  avatarSrc,
  isGuest,
  onProfile,
  onSettings,
  onSignOut,
  onSignIn,
  onSignUp,
}: {
  signedIn: boolean;
  displayName: string;
  avatarSrc?: string;
  isGuest: boolean;
  onProfile?: () => void;
  onSettings: () => void;
  onSignOut: () => void;
  onSignIn: () => void;
  onSignUp: () => void;
}) {
  const { t } = useTranslation("prototype");
  return signedIn ? (
    <Menu>
      <HeaderControl variant="profile">
        <MenuButton aria-label={t("profile")}>
          {avatarSrc ? (
            <img
              src={avatarSrc}
              alt=""
              className="size-10 rounded-full object-cover"
            />
          ) : (
            displayName.slice(0, 1).toUpperCase()
          )}
        </MenuButton>
      </HeaderControl>
      <MenuPanel anchor="bottom end">
        {onProfile && (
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
            {t(isGuest ? "claimAccount" : "yourProfile")}
          </MenuAction>
        )}
        <MenuAction
          icon={<Settings size={18} aria-hidden="true" />}
          onClick={onSettings}
        >
          {t("settings")}
        </MenuAction>
        <MenuAction
          icon={<LogOut size={18} aria-hidden="true" />}
          onClick={onSignOut}
        >
          {t("logOut")}
        </MenuAction>
      </MenuPanel>
    </Menu>
  ) : (
    <>
      <HeaderControl variant="signup">
        <button type="button" onClick={onSignUp}>
          <UserRoundPlus size={20} aria-hidden="true" />
          {t("signUp")}
        </button>
      </HeaderControl>
      <HeaderControl variant="auth">
        <button type="button" onClick={onSignIn}>
          <LogIn size={20} aria-hidden="true" />
          {t("signIn")}
        </button>
      </HeaderControl>
    </>
  );
}
