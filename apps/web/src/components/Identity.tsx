import { Menu, MenuButton, MenuItem, MenuItems } from "@headlessui/react";
import { Check, Copy, Ellipsis } from "lucide-react";
import { createContext, useContext, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { createIdentityDirectory, type PublicPerson } from "../identity";
import type { DirectThread, Partner } from "../chat/direct";
import type { ActionResult } from "../chat/useChat";
import { AvatarIcon } from "./Avatar";
import { useMemberFeatures } from "./MemberFeatures";
import { Modal } from "./Modal";
import { Button } from "./Button";
import { ErrorAlert } from "./ErrorAlert";
import { ThreadActions } from "./ThreadActions";
import { MENU_ITEM, MENU_SURFACE } from "./dropdown";
import { ReturnFocus, useSharedRef } from "./ReturnFocus";

const IdentityContext = createContext(createIdentityDirectory([]));
export const IdentityProvider = IdentityContext.Provider;
export const useIdentityNames = () => useContext(IdentityContext);
type IdentityActionHandlers = {
  selfGuestId: string;
  onMessage: (person: Partner) => void;
  onSetBlocked: (guestId: string, blocked: boolean) => Promise<ActionResult>;
  onSetMuted: (guestId: string, muted: boolean) => void;
  blockedIds: string[];
  threads: DirectThread[];
};
const IdentityActions = createContext<IdentityActionHandlers | null>(null);
export const IdentityActionsProvider = IdentityActions.Provider;
export const useIdentityActions = () => useContext(IdentityActions);

const messageActionItem = `${MENU_ITEM} gap-2 px-3 py-2 wrap-anywhere`;

export function MessagePersonActions({
  person,
  present,
}: {
  person: Partner;
  present: boolean;
}) {
  const { t } = useTranslation();
  const names = useIdentityNames();
  const actions = useIdentityActions();
  const [button, setButton] = useSharedRef<HTMLButtonElement>();

  if (!actions || actions.selfGuestId === person.guestId) return null;

  const name = names.label(person);
  const thread = actions.threads.find(
    (candidate) => candidate.guestId === person.guestId,
  );
  const blocked = actions.blockedIds.includes(person.guestId);

  return (
    <Menu>
      <MenuButton
        ref={setButton}
        aria-label={t("person.actions", { name })}
        title={t("person.actions", { name })}
        tabIndex={-1}
        className="grid size-7 shrink-0 place-items-center rounded-full text-neutral-300 outline-none hover:bg-neutral-700 focus-visible:outline-2 focus-visible:outline-indigo-400"
      >
        <Ellipsis aria-hidden="true" className="size-4" />
      </MenuButton>
      <MenuItems
        modal={false}
        anchor={{ to: "bottom end", gap: 3, padding: 8 }}
        className={`z-50 w-48 max-w-[calc(100vw-1rem)] ${MENU_SURFACE}`}
      >
        <ReturnFocus to={button} />
        <MenuItem disabled={!present}>
          <button
            type="button"
            onClick={() => actions.onMessage(person)}
            className={messageActionItem}
          >
            {t("person.message", { name })}
          </button>
        </MenuItem>
        <MenuItem disabled={!present && !thread}>
          <button
            type="button"
            onClick={() => actions.onMessage(person)}
            className={messageActionItem}
          >
            {t("person.openChat")}
          </button>
        </MenuItem>
        {person.role !== "moderator" && (
          <MenuItem>
            <button
              type="button"
              aria-label={t(blocked ? "dm.unblock" : "dm.block", { name })}
              onClick={() =>
                void actions.onSetBlocked(person.guestId, !blocked)
              }
              className={messageActionItem}
            >
              {t(blocked ? "dm.unblockAction" : "dm.blockAction")}
            </button>
          </MenuItem>
        )}
      </MenuItems>
    </Menu>
  );
}

export function IdentityName({ person }: { person: PublicPerson }) {
  const names = useIdentityNames();
  const tagged = names.label(person) !== person.nickname;
  return (
    <span
      title={names.label(person)}
      className="inline-flex min-w-0 max-w-full items-baseline gap-1"
    >
      <span className="truncate">{person.nickname}</span>
      {tagged && (
        <span className="shrink-0 font-mono text-xs text-neutral-400">
          &middot; {names.shortTag(person.guestId)}
        </span>
      )}
    </span>
  );
}

export function IdentityDetails({
  person,
}: {
  person: PublicPerson & { role?: Partner["role"]; present?: boolean };
}) {
  const { t } = useTranslation();
  const names = useIdentityNames();
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "error">(
    "idle",
  );
  const tag = names.shortTag(person.guestId);
  const copyTag = async () => {
    try {
      await navigator.clipboard.writeText(tag);
      setCopyStatus("copied");
    } catch {
      setCopyStatus("error");
    }
  };
  const profile = { ...person, ...names.person(person.guestId) };
  const role =
    person.role ?? (person.guestId.startsWith("m-") ? "member" : "guest");
  return (
    <span className="block min-w-0 flex-1 text-sm">
      <span className="block wrap-anywhere font-semibold">
        {profile.nickname}
      </span>
      <span
        className={`mt-0.5 block text-xs ${role === "moderator" ? "font-semibold text-green-400" : "text-neutral-400"}`}
      >
        {t(
          role === "moderator"
            ? "room.moderatorBadge"
            : role === "member"
              ? "identity.member"
              : "identity.guest",
        )}
      </span>
      <span className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-3 gap-y-2 border-t border-white/10 pt-3 text-xs">
        <span className="wrap-anywhere text-neutral-400">
          {t("identity.publicTag")}
        </span>
        <span className="flex min-w-0 items-center justify-end gap-2">
          <span
            aria-label={t("identity.publicTag")}
            className="min-w-0 select-text text-right wrap-anywhere font-mono text-neutral-300"
          >
            {tag}
          </span>
          <button
            type="button"
            aria-label={t("identity.copyTag")}
            title={t(
              copyStatus === "copied"
                ? "identity.copied"
                : copyStatus === "error"
                  ? "identity.copyFailed"
                  : "identity.copyTag",
            )}
            onClick={copyTag}
            className="grid size-6 shrink-0 place-items-center rounded text-neutral-400 outline-none hover:bg-neutral-800 hover:text-neutral-100 focus-visible:outline-2 focus-visible:outline-indigo-400"
          >
            {copyStatus === "copied" ? (
              <Check className="size-3.5" aria-hidden="true" />
            ) : (
              <Copy className="size-3.5" aria-hidden="true" />
            )}
          </button>
          <span role="status" className="sr-only">
            {copyStatus === "copied"
              ? t("identity.copied")
              : copyStatus === "error"
                ? t("identity.copyFailed")
                : ""}
          </span>
        </span>
        <span className="wrap-anywhere text-neutral-400">
          {t("avatar.legend")}
        </span>
        <span
          aria-label={t("avatar.legend")}
          className="text-right wrap-anywhere"
        >
          {t(`avatar.${profile.avatar ?? "other"}`)}
        </span>
        <span className="wrap-anywhere text-neutral-400">
          {t("profile.age")}
        </span>
        <span
          aria-label={t("profile.age")}
          className="text-right wrap-anywhere"
        >
          {profile.age ?? t("avatar.other")}
        </span>
        {profile.present !== undefined && (
          <>
            <span className="wrap-anywhere text-neutral-400">
              {t("person.status")}
            </span>
            <span
              aria-label={t("person.status")}
              className="text-right wrap-anywhere"
            >
              {t(profile.present ? "person.online" : "person.offline")}
            </span>
          </>
        )}
      </span>
    </span>
  );
}

export function IdentityProfileContent({
  person,
}: {
  person: Partner & { present?: boolean };
}) {
  const names = useIdentityNames();
  const profile = { ...person, ...names.person(person.guestId) };
  return (
    <div className="flex items-start gap-3">
      <AvatarIcon
        avatar={profile.avatar}
        picture={profile.picture}
        moderator={profile.role === "moderator"}
        dimmed={profile.present === false}
        large
      />
      <IdentityDetails person={person} />
    </div>
  );
}

export function IdentityProfile({
  person,
  children,
  tabIndex,
  listButton = false,
  nameButton = false,
  className,
  onSelect,
}: {
  person: Partner & { present?: boolean };
  children?: ReactNode;
  tabIndex?: number;
  listButton?: boolean;
  nameButton?: boolean;
  className?: string;
  onSelect?: () => void;
}) {
  const { t } = useTranslation();
  const features = useMemberFeatures();
  const [open, setOpen] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const actions = useContext(IdentityActions);
  const names = useIdentityNames();
  const label = t("person.profile", { name: names.label(person) });
  const profile = { ...person, ...names.person(person.guestId) };
  const buttonClass =
    className ??
    (nameButton
      ? "inline-flex min-w-0 cursor-pointer text-left hover:underline outline-none focus-visible:outline-2 focus-visible:outline-indigo-400"
      : listButton
        ? "grid size-9 shrink-0 place-items-center rounded outline-none hover:bg-neutral-800 focus-visible:outline-2 focus-visible:outline-indigo-400"
        : "inline-flex shrink-0 rounded-full outline-none focus-visible:outline-2 focus-visible:outline-indigo-400");
  const own = actions?.selfGuestId === person.guestId;
  const thread = actions?.threads.find(
    (value) => value.guestId === person.guestId,
  );
  const blocked = actions?.blockedIds.includes(person.guestId) ?? false;
  const offlineSimulatedMember =
    profile.present === false &&
    person.role === "member" &&
    features?.simulation?.targetFor(person.guestId) != null;
  if (
    features &&
    (features.canOpenProfile(person.guestId) || offlineSimulatedMember)
  ) {
    return (
      <button
        type="button"
        tabIndex={tabIndex}
        aria-label={nameButton ? undefined : label}
        title={label}
        className={buttonClass}
        onClick={(event) => {
          event.stopPropagation();
          if (onSelect) onSelect();
          else features.openProfile(person.guestId);
        }}
      >
        {children ?? (
          <AvatarIcon
            avatar={person.avatar}
            picture={person.picture}
            dimmed={profile.present === false}
            small
          />
        )}
      </button>
    );
  }
  return (
    <span
      className={
        nameButton || listButton
          ? "inline-flex min-w-0 flex-1"
          : "inline-flex shrink-0"
      }
    >
      <button
        type="button"
        tabIndex={tabIndex}
        aria-label={nameButton ? undefined : label}
        title={label}
        aria-haspopup="dialog"
        onClick={(event) => {
          event.stopPropagation();
          if (onSelect) {
            onSelect();
            return;
          }
          setFailure(null);
          setOpen(true);
        }}
        className={buttonClass}
      >
        {children ?? (
          <AvatarIcon
            avatar={person.avatar}
            picture={person.picture}
            moderator={person.role === "moderator"}
            dimmed={profile.present === false}
            small
          />
        )}
      </button>
      {open && (
        <Modal
          title={label}
          onClose={() => setOpen(false)}
          closable
          actions={
            actions && !own ? (
              <ThreadActions
                name={names.label(person)}
                thread={thread ?? { ...person, muted: false }}
                blocked={blocked}
                onSetMuted={actions.onSetMuted}
                onSetBlocked={(guestId, on) => {
                  void actions
                    .onSetBlocked(guestId, on)
                    .then((result) =>
                      setFailure(result.ok ? null : result.error),
                    );
                }}
              />
            ) : undefined
          }
        >
          <IdentityProfileContent person={person} />
          {failure && <ErrorAlert code={failure} />}
          {actions && !own && (
            <Button
              disabled={
                blocked || thread?.blockedBy || profile.present === false
              }
              onClick={() => {
                setOpen(false);
                actions.onMessage(person);
              }}
            >
              {t("members.message")}
            </Button>
          )}
        </Modal>
      )}
    </span>
  );
}
