import { MenuButton } from "@headlessui/react";
import {
  Activity,
  Ban,
  LogOut,
  LogIn,
  Shield,
  User,
  UserPlus,
  Settings,
} from "lucide-react";
import { useTranslation } from "react-i18next";

import { PLAIN_AVATAR, type Avatar } from "../../../chat/avatar";
import { ADMIN_URL, HEALTH_URL } from "../../../config";
import { AvatarIcon } from "../../people/Avatar/Avatar";
import { Button } from "../Button/Button";
import { ReloadMenu } from "../../layout/ReloadMenu/ReloadMenu";
import { useMemberFeatures } from "../../people/MemberFeatures/MemberFeatures";
import { HeaderControl } from "../../../../components/layout/HeaderControl/HeaderControl";
import { MenuPanel } from "../../../../components/ui/MenuPanel/MenuPanel";
import {
  MenuAction,
  MenuLink,
} from "../../../../components/ui/MenuAction/MenuAction";

// Who is signed in, for the menu that opens from their avatar.
export interface MenuProfile {
  nickname: string;
  // A line under the name, such as an account's username.
  detail?: string;
  avatar?: Avatar;
  picture?: string;
  moderator?: boolean;
  guest?: boolean;
  onSignIn?: () => void;
  onCreateAccount?: () => void;
  onProfile: () => void;
  onAccountSettings?: () => void;
  onSignOut: () => void;
}

// The profile opens the account menu; without a profile, the header opens Settings directly.
export function MainMenu({
  profile,
  pending = false,
  onSettings,
}: {
  profile?: MenuProfile;
  pending?: boolean;
  edgeAligned?: boolean;
  onSettings: () => void;
}) {
  const { t } = useTranslation();
  const members = useMemberFeatures();

  if (!profile && pending)
    return (
      <span
        aria-hidden="true"
        className="size-9 animate-pulse rounded-md bg-neutral-800 motion-reduce:animate-none"
      />
    );

  if (!profile)
    return (
      <Button
        variant="icon"
        aria-label={t("settings.title")}
        title={t("settings.title")}
        aria-haspopup="dialog"
        onClick={onSettings}
        className="size-9 focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-indigo-400"
      >
        <Settings aria-hidden="true" className="h-5 w-5" />
      </Button>
    );

  return (
    <div>
      <ReloadMenu name="main">
        <HeaderControl variant="profile">
          <MenuButton
            aria-label={t("profile.open", { name: profile.nickname })}
            className="data-focus:outline-2 data-focus:outline-solid data-focus:outline-indigo-400"
          >
            {profile.picture ? (
              <AvatarIcon
                avatar={profile.avatar ?? PLAIN_AVATAR}
                picture={profile.picture}
                small
                titled={false}
              />
            ) : (
              profile.nickname.slice(0, 1).toUpperCase()
            )}
          </MenuButton>
        </HeaderControl>
        <MenuPanel anchor="bottom end" modal={false}>
          <MenuAction
            icon={<User size={18} aria-hidden="true" />}
            onClick={profile.onProfile}
          >
            {t("profile.title")}
          </MenuAction>
          {profile.onAccountSettings && (
            <MenuAction
              icon={<Settings size={18} aria-hidden="true" />}
              onClick={profile.onAccountSettings}
            >
              {t("profile.accountSettings")}
            </MenuAction>
          )}
          <MenuAction
            icon={<Settings size={18} aria-hidden="true" />}
            onClick={onSettings}
          >
            {t("settings.title")}
          </MenuAction>
          {members && (
            <MenuAction
              icon={<Ban size={18} aria-hidden="true" />}
              onClick={members.openBlocked}
            >
              {t("members.blockedPeople")}
            </MenuAction>
          )}
          {profile.guest && profile.onCreateAccount && (
            <MenuAction
              icon={<UserPlus size={18} aria-hidden="true" />}
              onClick={profile.onCreateAccount}
            >
              {t("account.claimTitle")}
            </MenuAction>
          )}
          {profile.guest && profile.onSignIn && (
            <MenuAction
              icon={<LogIn size={18} aria-hidden="true" />}
              onClick={profile.onSignIn}
            >
              {t("account.signInExisting")}
            </MenuAction>
          )}
          {profile.moderator && (
            <>
              <MenuLink
                href={HEALTH_URL}
                target="_blank"
                rel="noopener noreferrer"
                icon={<Activity size={18} aria-hidden="true" />}
                onClick={(_, close) => close()}
              >
                {t("staffLinks.health")}
              </MenuLink>
              <MenuLink
                href={ADMIN_URL}
                target="_blank"
                rel="noopener noreferrer"
                icon={<Shield size={18} aria-hidden="true" />}
                onClick={(_, close) => close()}
              >
                {t("staffLinks.admin")}
              </MenuLink>
            </>
          )}
          <MenuAction
            icon={<LogOut size={18} aria-hidden="true" />}
            onClick={profile.onSignOut}
          >
            {t(profile.guest ? "account.endGuestSession" : "account.signOut")}
          </MenuAction>
        </MenuPanel>
      </ReloadMenu>
    </div>
  );
}
