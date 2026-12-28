import { Check, Copy, Flag, MessageSquare, UserRound } from "lucide-react";
import {
  createContext,
  useContext,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useTranslation } from "react-i18next";

import { createIdentityDirectory, type PublicPerson } from "../../../identity";
import type { DirectThread, Partner } from "../../../chat/direct";
import type { ActionResult } from "../../../chat/useChat";
import { AvatarIcon } from "../Avatar/Avatar";
import { useMemberFeatures } from "../MemberFeatures/MemberFeatures";
import { Modal } from "../../ui/Modal/Modal";
import { Button } from "../../ui/Button/Button";
import { ErrorAlert } from "../../ui/ErrorAlert/ErrorAlert";
import { ThreadActions } from "../../chat/ThreadActions/ThreadActions";
import { ActionMenu, ActionMenuItem } from "../../ui/ActionMenu/ActionMenu";
import {
  BlockPersonAction,
  FavoritePersonAction,
} from "../PersonActions/PersonActions";
import { PersonStatusTags } from "../../chat/DirectLists/DirectLists";

const IdentityContext = createContext(createIdentityDirectory([]));
export const IdentityProvider = IdentityContext.Provider;
export const useIdentityNames = () => useContext(IdentityContext);
type IdentityActionHandlers = {
  selfGuestId: string;
  onMessage: (person: Partner) => void;
  onSetBlocked: (guestId: string, blocked: boolean) => Promise<ActionResult>;
  onSetMuted: (guestId: string, muted: boolean) => void;
  onActionError: (error: string | null, name: string) => void;
  blockedIds: string[];
  reportedIds?: string[];
  blockedByIds?: string[];
  threads: DirectThread[];
  onViewPersonReport?: (person: Partner) => void;
};
const IdentityActions = createContext<IdentityActionHandlers | null>(null);
export const IdentityActionsProvider = IdentityActions.Provider;
export const useIdentityActions = () => useContext(IdentityActions);

export function MessagePersonActions({
  person,
  present,
  favorite = false,
  unavailable = false,
  reported = false,
  onReport,
  messageReported = false,
}: {
  person: Partner;
  present: boolean;
  favorite?: boolean;
  unavailable?: boolean;
  reported?: boolean;
  onReport?: () => void;
  messageReported?: boolean;
}) {
  const { t } = useTranslation();
  const names = useIdentityNames();
  const actions = useIdentityActions();
  const features = useMemberFeatures();
  const { openProfile, dialog } = useIdentityProfile({ ...person, present });
  const [busy, setBusy] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);

  if (!actions || actions.selfGuestId === person.guestId) return null;

  const name = names.label(person);
  const simulation = features?.simulation;
  const target = simulation?.targetFor(person.guestId);
  const simulated = Boolean(
    target &&
    (features?.simulationActive ||
      features?.simulationFavoritesOnly ||
      (!present && person.role === "member")),
  );
  const simulatedBlocked = simulated
    ? (simulation?.people.find((peer) => peer.id === target)?.blocked ?? false)
    : false;
  const directBlocked = actions.blockedIds.includes(person.guestId);
  const blocked = directBlocked || simulatedBlocked;
  const thread = actions.threads.find(
    (value) => value.guestId === person.guestId,
  );
  const blockedBy =
    actions.blockedByIds?.includes(person.guestId) ||
    actions.threads.some(
      (thread) => thread.guestId === person.guestId && thread.blockedBy,
    ) ||
    (simulated &&
      simulation?.people.some(
        (peer) => peer.id === target && peer.contact === "unavailable",
      ));
  const favoritable =
    person.role === "member" &&
    features &&
    (features.canOpenProfile(person.guestId) || simulated);
  const run = async (action: () => Promise<void>) => {
    actions.onActionError(null, name);
    setBusy(true);
    try {
      await action();
    } catch (error) {
      actions.onActionError(
        error instanceof Error ? error.message : "unavailable",
        name,
      );
    } finally {
      setBusy(false);
    }
  };
  const setBlocked = () =>
    run(async () => {
      if (simulated && features && target) {
        if (directBlocked) {
          const result = await actions.onSetBlocked(person.guestId, false);
          if (!result.ok) throw new Error(result.error);
        }
        if (!blocked || simulatedBlocked) {
          const result = await features.request({
            action: blocked ? "unblock" : "block",
            target,
          });
          if (result.kind !== "ok") throw new Error("unavailable");
        }
      } else {
        const result = await actions.onSetBlocked(person.guestId, !blocked);
        if (!result.ok) throw new Error(result.error);
      }
    });

  const openDialog = (open: () => void) => {
    menuButton.current?.focus({ preventScroll: true });
    open();
  };

  return (
    <>
      <ActionMenu
        label={t("person.actions", { name })}
        title={t("person.actions", { name })}
        tabIndex={-1}
        buttonRef={menuButton}
        triggerClassName="grid size-7 shrink-0 place-items-center rounded-full text-neutral-300 outline-none hover:bg-neutral-700 focus-visible:outline-2 focus-visible:outline-indigo-400"
      >
        <ActionMenuItem onClick={() => openDialog(openProfile)}>
          <UserRound aria-hidden="true" className="size-4" />
          {t("person.viewProfile")}
        </ActionMenuItem>
        <ActionMenuItem
          disabled={!present && !thread && !simulated}
          onClick={() => actions.onMessage(person)}
          className="wrap-anywhere"
        >
          <MessageSquare aria-hidden="true" className="size-4" />
          {t("dm.openChat")}
        </ActionMenuItem>
        {favoritable && (
          <FavoritePersonAction
            favorite={favorite}
            unavailable={unavailable || blocked || !!blockedBy}
            disabled={busy}
            onClick={() =>
              void run(async () => {
                const result = await features.request({
                  action: favorite ? "unfavorite" : "favorite",
                  target: simulated && target ? target : person.guestId,
                });
                if (result.kind !== "ok") throw new Error("unavailable");
                features.refreshFavorites();
              })
            }
          />
        )}
        {person.role !== "moderator" && !reported && (
          <BlockPersonAction
            blocked={blocked}
            onClick={() => void setBlocked()}
            disabled={busy}
          />
        )}
        {(onReport || actions.onViewPersonReport) &&
          person.role !== "moderator" && (
            <ActionMenuItem
              onClick={() =>
                openDialog(
                  onReport ?? (() => actions.onViewPersonReport?.(person)),
                )
              }
            >
              <Flag
                aria-hidden="true"
                size={18}
                fill={messageReported || reported ? "currentColor" : "none"}
              />
              {messageReported || reported
                ? t("report.view")
                : t("person.reportPerson")}
            </ActionMenuItem>
          )}
      </ActionMenu>
      {dialog}
    </>
  );
}

export function IdentityName({
  person,
  titled = true,
}: {
  person: PublicPerson;
  titled?: boolean;
}) {
  const names = useIdentityNames();
  const tagged = names.label(person) !== person.nickname;
  return (
    <span
      title={titled ? names.label(person) : undefined}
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
  person: Partner & { present?: boolean };
}) {
  const { t } = useTranslation();
  const names = useIdentityNames();
  const actions = useIdentityActions();
  const reported = actions?.reportedIds?.includes(person.guestId) ?? false;
  const blocked =
    reported || (actions?.blockedIds.includes(person.guestId) ?? false);
  const viewReport = actions?.onViewPersonReport;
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
      {(blocked || reported) && (
        <span className="mt-1 flex flex-wrap gap-1">
          <PersonStatusTags
            blocked={blocked}
            reported={reported}
            onViewReport={viewReport ? () => viewReport(person) : undefined}
          />
        </span>
      )}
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
  const names = useIdentityNames();
  const label = t("person.profile", { name: names.label(person) });
  const { openProfile, dialog, isMemberProfile } = useIdentityProfile(person);
  const buttonClass =
    className ??
    (nameButton
      ? "inline-flex min-w-0 cursor-pointer text-left hover:underline outline-none focus-visible:outline-2 focus-visible:outline-indigo-400"
      : listButton
        ? "grid size-9 shrink-0 place-items-center rounded outline-none hover:bg-neutral-800 focus-visible:outline-2 focus-visible:outline-indigo-400"
        : "inline-flex shrink-0 cursor-pointer rounded-full outline-none hover:brightness-125 focus-visible:brightness-125 focus-visible:outline-2 focus-visible:outline-indigo-400 motion-safe:transition-[filter]");
  const button = (
    <button
      type="button"
      tabIndex={tabIndex}
      aria-label={nameButton ? undefined : label}
      title={listButton ? undefined : label}
      aria-haspopup={isMemberProfile ? undefined : "dialog"}
      onClick={(event) => {
        event.stopPropagation();
        if (onSelect) onSelect();
        else openProfile();
      }}
      className={buttonClass}
    >
      {children ?? (
        <AvatarIcon
          avatar={person.avatar}
          picture={person.picture}
          moderator={person.role === "moderator"}
          dimmed={
            { ...person, ...names.person(person.guestId) }.present === false
          }
          small
        />
      )}
    </button>
  );
  if (isMemberProfile) return button;
  return (
    <span
      className={
        nameButton || listButton
          ? "inline-flex min-w-0 flex-1"
          : "inline-flex shrink-0"
      }
    >
      {button}
      {dialog}
    </span>
  );
}

export function useIdentityProfile(person: Partner & { present?: boolean }) {
  const { t } = useTranslation();
  const features = useMemberFeatures();
  const [open, setOpen] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const actions = useContext(IdentityActions);
  const names = useIdentityNames();
  const label = t("person.profile", { name: names.label(person) });
  const profile = { ...person, ...names.person(person.guestId) };
  const own = actions?.selfGuestId === person.guestId;
  const thread = actions?.threads.find(
    (value) => value.guestId === person.guestId,
  );
  const blocked = actions?.blockedIds.includes(person.guestId) ?? false;
  const offlineSimulatedMember =
    profile.present === false &&
    person.role === "member" &&
    features?.simulation?.targetFor(person.guestId) != null;
  const isMemberProfile = Boolean(
    features &&
    (features.canOpenProfile(person.guestId) || offlineSimulatedMember),
  );
  const openProfile = () => {
    if (
      features &&
      (features.canOpenProfile(person.guestId) || offlineSimulatedMember)
    ) {
      features.openProfile(person.guestId);
    } else {
      setFailure(null);
      setOpen(true);
    }
  };
  return {
    openProfile,
    isMemberProfile,
    dialog: open && (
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
            disabled={blocked || thread?.blockedBy || profile.present === false}
            onClick={() => {
              setOpen(false);
              actions.onMessage(person);
            }}
          >
            {t("dm.openChat")}
          </Button>
        )}
      </Modal>
    ),
  };
}
