import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useEffectEvent,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import type { Editor, JSONContent } from "@tiptap/core";
import { Menu, MenuButton, MenuItem, MenuItems } from "@headlessui/react";
import {
  Ban,
  Ellipsis,
  Mail,
  MapPin,
  Pencil,
  Star,
  UserCheck,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  MEMBER_INTRODUCTION_LIMIT,
  MEMBER_MESSAGE_LIMIT,
  type MemberCommand,
  type MemberMessage,
  type MemberProfile,
  type MemberReply,
} from "../../../../shared/memberProtocol.mjs";
import { memberAction, type MemberRequest } from "../memberApi";
import type { MemberSimulation } from "../memberSimulation";
import { parseAvatar } from "../chat/avatar";
import { messageParts } from "../chat/gifs";
import { useComposer } from "../chat/useComposer";
import { AvatarIcon } from "./Avatar";
import {
  CHAT_PERSON_BUTTON_CLASS,
  ChatBackButton,
  ChatHeader,
} from "./ChatHeader";
import { Button } from "./Button";
import { ErrorAlert } from "./ErrorAlert";
import { Notice } from "./Notice";
import { Modal } from "./Modal";
import { ReportDialog } from "./ReportDialog";
import { ProfileListField } from "./ProfileListField";
import { MENU_ITEM, MENU_SURFACE } from "./dropdown";
import { ReturnFocus, useSharedRef } from "./ReturnFocus";
import { Timestamp } from "./Timestamp";
import { MessageEntry } from "./MessageEntry";
import { NAV_STOP_CLASS, navStop } from "../rowNavigation";
import type { Reaction } from "../chat/reactions";
import { messagePresentation } from "./messagePresentation";
import { ComposerBar } from "./ComposerBar";
import { GifImage } from "./GifImage";
import { YouTubeEmbed } from "./YouTubeEmbed";

type View =
  | { kind: "inbox"; reported?: string }
  | { kind: "blocked" }
  | {
      kind: "profile";
      target: string;
      returnTo?: { target: string; scrollTop: number };
    }
  | { kind: "conversation"; target: string; scrollTop?: number };
type Draft = { text: string; key: string; document?: JSONContent };
type Features = {
  openProfile: (target: string) => void;
  openConversation: (target: string) => void;
  closeConversation: () => void;
  conversation: ReactNode;
  conversationTarget: string | null;
  openInbox: () => void;
  openBlocked: () => void;
  request: MemberRequest;
  revision: number;
  unread: number;
  error: string | null;
  canOpenProfile: (target: string) => boolean;
  simulation: MemberSimulation | null;
  simulationActive: boolean;
  simulationFavoritesOnly: boolean;
  guestMode: boolean;
  toggleSimulation?: () => void;
  ownProfile: ReactNode;
  profileEditor: ReactNode;
  favoritesRevision: number;
  refreshFavorites: () => void;
};
const Context = createContext<Features | null>(null);
const EMPTY_MESSAGES: MemberMessage[] = [];
export const useMemberFeatures = () => useContext(Context);
const subscribeNone = () => () => {};
const zero = () => 0;
const OWN_PROFILE: View = { kind: "profile", target: "self" };
const GUEST_ID =
  /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;

export function MemberFeaturesProvider({
  token,
  identity = token,
  simulation = null,
  simulationFavoritesOnly = false,
  onOpenOwnProfile,
  onOpenOverlay,
  ownId,
  inRoom = false,
  guest = false,
  children,
}: {
  token: string | null;
  identity?: string | null;
  simulation?: MemberSimulation | null;
  simulationFavoritesOnly?: boolean;
  onOpenOwnProfile?: () => void;
  onOpenOverlay?: () => void;
  ownId?: string;
  inRoom?: boolean;
  // The token stands in for a guest, whose conversations last only as long as the session.
  guest?: boolean;
  children: ReactNode;
}) {
  const revision = useSyncExternalStore(
    simulation?.subscribe ?? subscribeNone,
    simulation?.snapshot ?? zero,
    zero,
  );
  const enabled = Boolean(token || simulation);
  const request = useCallback<MemberRequest>(
    async (command, signal) => {
      if (simulation)
        return simulation.request(
          "target" in command
            ? {
                ...command,
                target:
                  simulation.targetFor(String(command.target)) ??
                  command.target,
              }
            : command,
          signal,
        );
      if (!token) throw new Error("invalid_token");
      return memberAction(token, command, signal);
    },
    [simulation, token],
  );
  const [view, setView] = useState<View | null>(null);
  // On by default: fake people must go through the same approval flow as real ones.
  const [simulationActive, setSimulationActive] = useState(true);
  const [unread, setUnread] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [favoritesRevision, setFavoritesRevision] = useState(0);
  const drafts = useRef(new Map<string, Draft>());
  const [previousIdentity, setPreviousIdentity] = useState(identity);
  const resetVersion = simulation?.resetVersion ?? 0;
  const [previousReset, setPreviousReset] = useState(resetVersion);
  if (resetVersion !== previousReset) {
    setPreviousReset(resetVersion);
    drafts.current.clear();
    if (simulation && view)
      setView(simulationFavoritesOnly ? null : { kind: "inbox" });
  }
  if (identity !== previousIdentity) {
    setPreviousIdentity(identity);
    setView(null);
    setSimulationActive(true);
    setUnread(0);
    setError(null);
    setFavoritesRevision((value) => value + 1);
    drafts.current.clear();
  }
  const openProfile = useCallback(
    (target: string) => {
      const own = target === "self" || target === ownId;
      if (simulation) setSimulationActive(true);
      if (own && onOpenOwnProfile) {
        setView((previous) =>
          previous?.kind === "conversation"
            ? previous
            : previous?.kind === "profile" && previous.returnTo
              ? { kind: "conversation", ...previous.returnTo }
              : null,
        );
        onOpenOwnProfile();
        return;
      }
      setView((previous) => ({
        kind: "profile",
        target: own ? "self" : (simulation?.targetFor(target) ?? target),
        ...(inRoom && previous?.kind === "conversation"
          ? {
              returnTo: {
                target: previous.target,
                scrollTop: previous.scrollTop ?? 0,
              },
            }
          : previous?.kind === "profile" && previous.returnTo
            ? { returnTo: previous.returnTo }
            : {}),
      }));
    },
    [simulation, onOpenOwnProfile, ownId, inRoom],
  );
  const navigate = (next: View | null) => {
    if (next?.kind === "profile" && next.target === "self") {
      openProfile("self");
    } else {
      setView(next);
    }
  };
  const notifyOverlayOpen = useEffectEvent(() => onOpenOverlay?.());
  useEffect(() => {
    if (view) notifyOverlayOpen();
  }, [view]);
  const openInbox = useCallback(() => {
    if (simulation) setSimulationActive(true);
    setView({ kind: "inbox" });
  }, [simulation]);
  const openConversation = (target: string) => {
    if (simulation) setSimulationActive(true);
    setView({
      kind: "conversation",
      target: simulation?.targetFor(target) ?? target,
    });
  };
  const openBlocked = () => {
    if (simulation) setSimulationActive(true);
    setView({ kind: "blocked" });
  };
  const inlineConversation = useMemo<View | null>(
    () =>
      inRoom && view?.kind === "conversation"
        ? view
        : inRoom && view?.kind === "profile" && view.returnTo
          ? { kind: "conversation", ...view.returnTo }
          : null,
    [inRoom, view],
  );
  useEffect(() => {
    if (!enabled) {
      setView(null);
      setUnread(0);
      setError(null);
      drafts.current.clear();
      return;
    }
    const controller = new AbortController();
    let busy = false;
    const refresh = async () => {
      if (busy || document.visibilityState === "hidden") return;
      busy = true;
      try {
        const result = await request({ action: "unread" }, controller.signal);
        if (result.kind !== "unread") throw new Error("unavailable");
        setUnread(result.count);
        setError(null);
      } catch (failure) {
        if (!controller.signal.aborted)
          setError(failure instanceof Error ? failure.message : "unavailable");
      } finally {
        busy = false;
      }
    };
    void refresh();
    const interval = setInterval(() => void refresh(), 15000);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      controller.abort();
      clearInterval(interval);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [request, revision, enabled]);
  return (
    <Context
      value={
        enabled
          ? {
              openProfile,
              openConversation,
              closeConversation: () => setView(null),
              conversationTarget:
                inlineConversation?.kind === "conversation"
                  ? inlineConversation.target
                  : null,
              conversation:
                inlineConversation?.kind === "conversation" ? (
                  <MemberOverlayContent
                    key={`conversation:${inlineConversation.target}:${resetVersion}`}
                    request={request}
                    revision={revision}
                    simulated={Boolean(simulation)}
                    view={inlineConversation}
                    setView={navigate}
                    drafts={drafts.current}
                    inline
                  />
                ) : null,
              openInbox,
              openBlocked,
              request,
              revision,
              unread,
              error,
              simulation,
              simulationActive,
              simulationFavoritesOnly,
              guestMode: guest && !simulation,
              ownProfile: (
                <MemberOverlayContent
                  key={resetVersion}
                  request={request}
                  revision={revision}
                  simulated={Boolean(simulation)}
                  view={OWN_PROFILE}
                  setView={navigate}
                  drafts={drafts.current}
                  embedded
                  editableOwner={false}
                />
              ),
              profileEditor: (
                <MemberOverlayContent
                  key={resetVersion}
                  request={request}
                  revision={revision}
                  simulated={Boolean(simulation)}
                  view={OWN_PROFILE}
                  setView={navigate}
                  drafts={drafts.current}
                  embedded
                  editorOnly
                />
              ),
              favoritesRevision,
              refreshFavorites: () =>
                setFavoritesRevision((value) => value + 1),
              toggleSimulation: simulation
                ? () => {
                    setSimulationActive(!simulationActive);
                    setView(null);
                  }
                : undefined,
              canOpenProfile: (target) =>
                target === "self" ||
                target === ownId ||
                (simulation
                  ? (simulationActive || simulationFavoritesOnly) &&
                    simulation.isMember(target)
                  : target.startsWith("m-") || GUEST_ID.test(target)),
            }
          : null
      }
    >
      {children}
      {enabled && view && !(inRoom && view.kind === "conversation") && (
        <MemberOverlay
          request={request}
          simulation={simulation}
          revision={revision}
          view={view}
          setView={navigate}
          drafts={drafts.current}
        />
      )}
    </Context>
  );
}

export function MemberInboxButton() {
  const features = useMemberFeatures();
  const { t } = useTranslation();
  if (!features || features.simulationFavoritesOnly) return null;
  return (
    <Button
      variant="icon"
      className="relative"
      onClick={features.openInbox}
      aria-label={t("members.inbox")}
      title={features.error ? t("errors.unavailable") : t("members.inbox")}
    >
      <Mail aria-hidden="true" className="size-5" />
      {features.unread > 0 && (
        <span className="absolute -right-1 -top-1 rounded-full bg-indigo-500 px-1 text-[10px]">
          {features.unread}
        </span>
      )}
    </Button>
  );
}

// What a reaction of the member's own is told apart by.
const SELF_REACTOR = "self";

// Failures a retry cannot fix; the view polls on its own and recovers once the person is reachable again.
const PERMANENT_LOAD_ERRORS = [
  "member_contact_unavailable",
  "member_not_found",
  "invalid_token",
];

function commandFor(view: View, page = 1): MemberCommand {
  if (view.kind === "inbox") return { action: "inbox", page };
  if (view.kind === "blocked") return { action: "blocked", page };
  if (view.kind === "conversation")
    return { action: "conversation", target: view.target, page };
  return { action: "profile", target: view.target };
}

function MemberOverlay({
  request,
  simulation,
  revision,
  view,
  setView,
  drafts,
}: {
  request: MemberRequest;
  simulation: MemberSimulation | null;
  revision: number;
  view: View;
  setView: (view: View | null) => void;
  drafts: Map<string, Draft>;
}) {
  const { t } = useTranslation();
  const title =
    view.kind === "blocked"
      ? t("members.blockedPeople")
      : view.kind === "inbox"
        ? t("members.inbox")
        : view.kind === "conversation"
          ? t("members.messages")
          : t("members.profile");
  const key = "target" in view ? `${view.kind}:${view.target}` : view.kind;
  return (
    <Modal
      title={simulation ? t("admin.members.title", { title }) : title}
      onClose={() =>
        setView(
          view.kind === "profile" && view.returnTo
            ? { kind: "conversation", ...view.returnTo }
            : null,
        )
      }
      closable
      size="wide"
    >
      <MemberOverlayContent
        key={`${key}:${simulation?.resetVersion ?? 0}`}
        request={request}
        revision={revision}
        simulated={Boolean(simulation)}
        view={view}
        setView={setView}
        drafts={drafts}
      />
    </Modal>
  );
}

function MemberOverlayContent({
  request,
  revision,
  simulated,
  view,
  setView,
  drafts,
  embedded = false,
  inline = false,
  editableOwner = true,
  editorOnly = false,
}: {
  request: MemberRequest;
  revision: number;
  simulated: boolean;
  view: View;
  setView: (view: View | null) => void;
  drafts: Map<string, Draft>;
  embedded?: boolean;
  inline?: boolean;
  editableOwner?: boolean;
  editorOnly?: boolean;
}) {
  const { t } = useTranslation();
  const features = useMemberFeatures();
  const [profileMenuButton, setProfileMenuButton] =
    useSharedRef<HTMLButtonElement>();
  const returnTo = view.kind === "profile" ? view.returnTo : undefined;
  const [reply, setReply] = useState<MemberReply | null>(null);
  // Who the conversation is with, kept when an error clears the reply.
  const [contact, setContact] = useState<MemberProfile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  // The person has stopped the conversation, which is still shown as last seen.
  const denied =
    view.kind === "conversation" &&
    reply?.kind === "conversation" &&
    loadError === "member_contact_unavailable";
  // Whether the member did the stopping, which decides what the notice offers; unknown until asked.
  const [blockedByMe, setBlockedByMe] = useState<boolean | null>(null);
  useEffect(() => {
    if (!denied || view.kind !== "conversation") {
      setBlockedByMe(null);
      return;
    }
    const controller = new AbortController();
    request({ action: "profile", target: view.target }, controller.signal)
      .then((value) => {
        if (!controller.signal.aborted)
          setBlockedByMe(value.kind === "profile" && value.profile.blocked);
      })
      .catch(() => {
        if (!controller.signal.aborted) setBlockedByMe(false);
      });
    return () => controller.abort();
  }, [denied, request, view]);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editorVersion, setEditorVersion] = useState(0);
  const [saved, setSaved] = useState(false);
  const [page, setPage] = useState(1);
  const [report, setReport] = useState<{
    profile: MemberProfile;
    message: MemberMessage;
  } | null>(null);
  const [clock, setClock] = useState(Date.now());
  const historyList = useRef<HTMLUListElement | null>(null);
  const restoreHistory = useCallback(
    (element: HTMLUListElement | null) => {
      historyList.current = element;
      if (
        element &&
        view.kind === "conversation" &&
        view.scrollTop !== undefined
      )
        element.scrollTop = view.scrollTop;
    },
    [view],
  );
  const offset = useRef(0);
  const active = useRef(true);
  const generation = useRef(0);
  const refresh = useCallback(
    async (signal?: AbortSignal) => {
      const requestGeneration = ++generation.current;
      try {
        const value = await request(commandFor(view, page), signal);
        if (
          !active.current ||
          signal?.aborted ||
          requestGeneration !== generation.current
        )
          return;
        offset.current = value.now - Date.now();
        setClock(value.now);
        setReply(value);
        if (value.kind === "conversation") setContact(value.profile);
        setLoadError(null);
        if (view.kind === "conversation" && value.kind === "conversation") {
          const keys =
            value.profile.contact === "accepted"
              ? value.messages
                  .filter((message) => !message.own)
                  .map((message) => message.key)
              : [];
          if (keys.length)
            await request(
              { action: "read", target: view.target, keys },
              signal,
            );
        }
      } catch (failure) {
        if (
          active.current &&
          !signal?.aborted &&
          requestGeneration === generation.current
        ) {
          const code =
            failure instanceof Error ? failure.message : "unavailable";
          setLoadError(code);
          // A conversation that is refused stays as it was last seen; only the way to write is taken away.
          const keep =
            code === "member_contact_unavailable" &&
            view.kind === "conversation";
          if (PERMANENT_LOAD_ERRORS.includes(code) && !keep) setReply(null);
        }
      }
    },
    [request, view, page],
  );
  useEffect(() => {
    active.current = true;
    const controller = new AbortController();
    let inFlight = false;
    const load = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        await refresh(controller.signal);
      } finally {
        inFlight = false;
      }
    };
    void load();
    const interval = setInterval(
      () => void load(),
      view.kind === "profile" ? 15000 : 3000,
    );
    return () => {
      active.current = false;
      controller.abort();
      clearInterval(interval);
    };
  }, [refresh, view.kind, revision]);
  const messages =
    reply?.kind === "conversation" ? reply.messages : EMPTY_MESSAGES;
  useEffect(() => {
    const now = Date.now() + offset.current;
    const deadline = messages
      .map((message) =>
        message.expiresAt ? Date.parse(message.expiresAt) : Infinity,
      )
      .filter((value) => value > now)
      .sort((a, b) => a - b)[0];
    if (deadline === undefined || !Number.isFinite(deadline)) return;
    const timeout = setTimeout(
      () => setClock(Date.now() + offset.current),
      Math.max(0, deadline - now),
    );
    return () => clearTimeout(timeout);
  }, [messages, clock]);
  const act = async (command: MemberCommand) => {
    if (busy) return false;
    setBusy(true);
    setError(null);
    try {
      await request(command);
      if (command.action === "favorite" || command.action === "unfavorite")
        features?.refreshFavorites();
      if (!active.current) return true;
      if (
        command.action === "report" ||
        (command.action === "block" && view.kind === "conversation")
      ) {
        generation.current++;
        setReply(null);
        setLoadError(null);
        if (command.action === "block") setView({ kind: "inbox" });
      } else await refresh();
      return true;
    } catch (failure) {
      if (active.current)
        setError(failure instanceof Error ? failure.message : "unavailable");
      return false;
    } finally {
      if (active.current) setBusy(false);
    }
  };
  const showProfile = (profile: MemberProfile) =>
    setView({
      kind: "profile",
      target: profile.id,
      ...(view.kind === "conversation"
        ? {
            returnTo: {
              target: view.target,
              scrollTop: historyList.current?.scrollTop ?? 0,
            },
          }
        : {}),
    });
  const person = (profile: MemberProfile) => {
    const content = (
      <>
        <AvatarIcon
          avatar={parseAvatar(profile.avatar)}
          picture={profile.picture ?? undefined}
          small
        />
        {profile.nickname}
      </>
    );
    return inline ? (
      <button
        type="button"
        className={CHAT_PERSON_BUTTON_CLASS}
        onClick={() => showProfile(profile)}
      >
        {content}
      </button>
    ) : (
      <Button
        variant="ghost"
        className="justify-start"
        onClick={() => showProfile(profile)}
      >
        {content}
      </Button>
    );
  };
  const reportButton = (profile: MemberProfile, message: MemberMessage) => (
    <Button variant="inline" onClick={() => setReport({ profile, message })}>
      {t("report.title")}
    </Button>
  );
  const profileActions = (profile: MemberProfile) => (
    <Menu>
      <MenuButton
        ref={setProfileMenuButton}
        aria-label={t("person.actions", { name: profile.nickname })}
        className="grid size-9 shrink-0 place-items-center rounded text-neutral-400 outline-none hover:bg-neutral-800 hover:text-neutral-100 data-focus:outline-2 data-focus:outline-indigo-400 data-open:bg-neutral-800"
      >
        <Ellipsis aria-hidden="true" className="size-4" />
      </MenuButton>
      <MenuItems
        modal={false}
        anchor={{ to: "bottom end", gap: 3, padding: 8 }}
        className={`z-50 w-48 max-w-[calc(100vw-1rem)] ${MENU_SURFACE}`}
      >
        <ReturnFocus to={profileMenuButton} />
        {profile.favoritable && (
          <MenuItem disabled={busy}>
            <button
              type="button"
              onClick={() =>
                void act({
                  action: profile.favorite ? "unfavorite" : "favorite",
                  target: profile.id,
                })
              }
              className={`${MENU_ITEM} gap-2 px-3 py-2`}
            >
              <Star aria-hidden="true" className="size-4" />
              {t(
                profile.favorite
                  ? "members.removeFavorite"
                  : "members.addFavorite",
              )}
            </button>
          </MenuItem>
        )}
        <MenuItem disabled={busy}>
          <button
            type="button"
            onClick={() =>
              void act({
                action: profile.blocked ? "unblock" : "block",
                target: profile.id,
              })
            }
            className={`${MENU_ITEM} gap-2 px-3 py-2`}
          >
            {profile.blocked ? (
              <UserCheck aria-hidden="true" className="size-4" />
            ) : (
              <Ban aria-hidden="true" className="size-4" />
            )}
            {t(profile.blocked ? "members.unblock" : "members.block")}
          </button>
        </MenuItem>
      </MenuItems>
    </Menu>
  );
  const messageContent = (message: MemberMessage) => {
    const bubble = `${messagePresentation({ mine: message.own, moderator: false, direct: false }).bubble} ${message.own ? "rounded-br-sm" : "rounded-bl-sm"}`;
    const parts = messageParts(message.text);
    if (!parts.some((part) => part.gif || part.youtube))
      return (
        <p
          className={`whitespace-pre-wrap wrap-anywhere rounded-2xl px-3 py-2 ${bubble}`}
        >
          {message.text}
        </p>
      );
    return (
      <div
        className={`flex max-w-full flex-col items-start gap-1 rounded-2xl p-1 ${bubble}`}
      >
        {parts.map((part, index) =>
          part.gif ? (
            <GifImage key={index} url={part.gif} />
          ) : part.youtube ? (
            <div key={index} className="w-80 max-w-full">
              <YouTubeEmbed url={part.youtube} />
            </div>
          ) : part.text.trim() ? (
            <p
              key={index}
              className="max-w-full whitespace-pre-wrap wrap-anywhere px-2 py-1"
            >
              {part.text}
            </p>
          ) : null,
        )}
      </div>
    );
  };
  const messageBody = (profile: MemberProfile, message: MemberMessage) => {
    // Nothing can be reacted to before the contact is accepted.
    const reactable =
      profile.contact === "accepted" &&
      !denied &&
      !message.key.startsWith("intro-");
    // Only the recipient reacts, so what a message has is its recipient's.
    const reacted: Reaction[] = message.reactions.map((emoji) => ({
      emoji,
      users: [
        message.own
          ? { guestId: profile.id, nickname: profile.nickname }
          : { guestId: SELF_REACTOR, nickname: t("members.you") },
      ],
    }));
    const appearance = messagePresentation({
      mine: message.own,
      moderator: false,
      direct: false,
    });
    return (
      <li
        key={message.key}
        data-side={message.own ? "right" : "left"}
        className={`flex min-w-0 items-end gap-2 ${message.own ? "flex-row-reverse" : ""}`}
      >
        {!message.own && (
          <button
            type="button"
            onClick={() => showProfile(profile)}
            aria-label={t("person.profile", { name: profile.nickname })}
            className="shrink-0 rounded-full"
          >
            <AvatarIcon
              avatar={parseAvatar(profile.avatar)}
              picture={profile.picture ?? undefined}
            />
          </button>
        )}
        <div
          className={`flex min-w-0 max-w-[80%] flex-col gap-1 ${message.own ? "items-end" : "items-start"}`}
        >
          <div className="flex max-w-full flex-wrap items-center gap-x-2 text-xs">
            {!message.own && (
              <span className={`font-semibold ${appearance.label}`}>
                {profile.nickname}
              </span>
            )}
            <Timestamp sentAt={message.sentAt} className="text-neutral-500" />
          </div>
          <MessageEntry
            id={message.key}
            mine={message.own}
            info={
              message.expiresAt
                ? t("members.expires", {
                    time: new Date(message.expiresAt).toLocaleString([], {
                      dateStyle: "short",
                      timeStyle: "short",
                    }),
                  })
                : undefined
            }
            reactions={
              reactable
                ? {
                    ownIds: [SELF_REACTOR],
                    onReact: (key, emoji) =>
                      void act({
                        action: "react",
                        target: profile.id,
                        key,
                        emoji,
                      }),
                  }
                : undefined
            }
            reacted={reacted}
            onReport={
              message.own ? undefined : () => setReport({ profile, message })
            }
          >
            <div
              {...navStop(message.key, true)}
              className={`max-w-full rounded-2xl ${NAV_STOP_CLASS}`}
            >
              {messageContent(message)}
            </div>
          </MessageEntry>
        </div>
      </li>
    );
  };
  const ConversationComposer = inline ? MemberInlineComposer : MemberComposer;
  const backToRoom = <ChatBackButton onClick={() => setView(null)} />;
  const conversationLost =
    view.kind === "conversation" && reply?.kind !== "conversation";
  const lostContact = conversationLost && contact && (
    <span className="flex min-w-0 items-center gap-2 text-sm font-semibold">
      <AvatarIcon
        avatar={parseAvatar(contact.avatar)}
        picture={contact.picture ?? undefined}
        small
      />
      <span className="truncate">{contact.nickname}</span>
    </span>
  );
  return (
    <div className={inline ? "flex min-h-0 flex-1 flex-col" : "space-y-4"}>
      {view.kind === "inbox" && view.reported && (
        <p role="status" className="text-sm text-green-400">
          {t("members.reportedAndBlocked", { name: view.reported })}
        </p>
      )}
      {!embedded && !inline && view.kind === "conversation" && (
        <Button variant="ghost" onClick={() => setView(null)}>
          {t("dm.back")}
        </Button>
      )}
      {!inline && lostContact}
      {inline && conversationLost && (
        <div className="flex min-w-0 items-center gap-2 pb-3">
          {backToRoom}
          {lostContact}
        </div>
      )}
      {(error || (loadError && !denied)) && (
        <div className="space-y-2 pb-3">
          <ErrorAlert
            code={error ?? loadError}
            onDismiss={error ? () => setError(null) : undefined}
          />
          {!error &&
            loadError &&
            !PERMANENT_LOAD_ERRORS.includes(loadError) && (
              <Button variant="link" onClick={() => void refresh()}>
                {t("members.retry")}
              </Button>
            )}
        </div>
      )}
      {!reply && !loadError && <p role="status">{t("members.loading")}</p>}
      {reply?.kind === "blocked" && (
        <div className="space-y-4">
          <p className="text-xs text-neutral-400">
            {t("members.blockedExplanation")}
          </p>
          {!reply.people.length && (
            <p className="text-sm text-neutral-400">
              {t("members.noBlockedPeople")}
            </p>
          )}
          {reply.people.map(({ profile, report }) => (
            <section
              key={profile.id}
              className="space-y-2 border-b border-neutral-700 pb-4 last:border-0"
            >
              <div className="flex items-center justify-between gap-3">
                {person(profile)}
                <Button
                  disabled={busy}
                  onClick={() =>
                    void act({ action: "unblock", target: profile.id })
                  }
                >
                  {t("members.unblock")}
                </Button>
              </div>
              {report && (
                <div className="space-y-1 text-sm text-neutral-300">
                  <p>
                    {t("members.reportReason", {
                      reason: t(`report.reasons.${report.reason}`),
                    })}
                  </p>
                  {report.note && (
                    <p className="whitespace-pre-wrap wrap-anywhere">
                      {report.note}
                    </p>
                  )}
                  <p className="text-xs text-neutral-400">
                    {new Date(report.reportedAt).toLocaleString()}
                  </p>
                </div>
              )}
            </section>
          ))}
        </div>
      )}
      {reply?.kind === "profile" && editorOnly && reply.profile.owner && (
        <section className="space-y-3">
          <h3 className="text-sm font-semibold">{t("members.bio")}</h3>
          <ProfileEditor
            key={editorVersion}
            profile={reply.profile}
            busy={busy}
            onSave={async (command) => {
              if (await act(command)) {
                setSaved(true);
              }
            }}
            onChange={() => setSaved(false)}
            onCancel={() => {
              setEditorVersion((value) => value + 1);
              setSaved(false);
            }}
          />
          {saved && (
            <p role="status" className="text-sm text-green-400">
              {t("notifications.saved")}
            </p>
          )}
        </section>
      )}
      {reply?.kind === "profile" && !editorOnly && (
        <>
          {!embedded && (
            <div className="flex items-center gap-4">
              <AvatarIcon
                avatar={parseAvatar(reply.profile.avatar)}
                picture={reply.profile.picture ?? undefined}
                large
              />
              <div className="min-w-0 flex-1">
                <h2 className="text-2xl font-semibold wrap-anywhere">
                  {reply.profile.nickname}
                </h2>
                <p className="mt-1 text-sm text-neutral-400">
                  {t("identity.member")}
                </p>
              </div>
              {!reply.profile.owner && profileActions(reply.profile)}
            </div>
          )}
          {reply.profile.owner && editing ? (
            <ProfileEditor
              profile={reply.profile}
              busy={busy}
              onSave={async (command) => {
                if (await act(command)) setEditing(false);
              }}
              onCancel={() => setEditing(false)}
            />
          ) : (
            <>
              {(reply.profile.bio || reply.profile.owner) && (
                <section className="space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="text-sm font-semibold">
                      {t("members.bio")}
                    </h3>
                    {reply.profile.owner && editableOwner && (
                      <Button
                        variant="link"
                        icon={Pencil}
                        onClick={() => setEditing(true)}
                      >
                        {t("members.edit")}
                      </Button>
                    )}
                  </div>
                  <p
                    className={`whitespace-pre-wrap wrap-anywhere text-sm ${reply.profile.bio ? "text-neutral-300" : "text-neutral-400"}`}
                  >
                    {reply.profile.bio || t("members.emptyBio")}
                  </p>
                </section>
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                {(["interests", "languages"] as const).map(
                  (field) =>
                    (reply.profile[field].length > 0 ||
                      reply.profile.owner) && (
                      <section key={field} className="space-y-2">
                        <h3 className="text-sm font-semibold">
                          {t(`members.${field}`)}
                        </h3>
                        <div className="flex flex-wrap gap-2">
                          {reply.profile[field].length ? (
                            reply.profile[field].map((item) => (
                              <span
                                key={item}
                                className="max-w-full rounded-full bg-indigo-500/10 px-3 py-1 text-xs text-indigo-200 wrap-anywhere"
                              >
                                {item}
                              </span>
                            ))
                          ) : (
                            <p className="text-sm text-neutral-400">
                              {t("members.notAdded")}
                            </p>
                          )}
                        </div>
                      </section>
                    ),
                )}
              </div>
              {reply.profile.cityRegion && (
                <p className="flex items-center gap-2 text-sm text-neutral-400">
                  <MapPin className="size-4 shrink-0" aria-hidden="true" />
                  <span className="wrap-anywhere">
                    {reply.profile.cityRegion}
                  </span>
                </p>
              )}
              {!reply.profile.owner && reply.profile.canReopen && (
                <div className="flex flex-wrap gap-2">
                  {reply.profile.canReopen && (
                    <Button
                      disabled={busy}
                      onClick={() =>
                        void act({
                          action: "reopen",
                          target: reply.profile.id,
                        })
                      }
                    >
                      {t("members.reopen")}
                    </Button>
                  )}
                </div>
              )}
              {!reply.profile.owner &&
                (returnTo ||
                  (!reply.profile.blocked &&
                    (reply.profile.contact !== "unavailable" ||
                      reply.profile.pendingIntroduction !== null))) && (
                  <Button
                    onClick={() =>
                      setView({
                        kind: "conversation",
                        target: returnTo?.target ?? reply.profile.id,
                        ...(returnTo && { scrollTop: returnTo.scrollTop }),
                      })
                    }
                  >
                    {t(
                      returnTo
                        ? "members.backToConversation"
                        : "members.message",
                    )}
                  </Button>
                )}
              {!reply.profile.owner &&
                reply.profile.contact === "unavailable" &&
                reply.profile.pendingIntroduction === null && (
                  <p className="text-sm text-neutral-400">
                    {t("members.contactUnavailable", {
                      name: reply.profile.nickname,
                    })}
                  </p>
                )}
            </>
          )}
        </>
      )}
      {reply?.kind === "inbox" && (
        <>
          <h2 className="font-semibold">{t("members.requests")}</h2>
          <p className="text-xs text-neutral-400">
            {t("members.requestsExplanation")}
          </p>
          {!reply.requests.length && (
            <p className="text-sm text-neutral-400">
              {t("members.noRequests")}
            </p>
          )}
          {reply.requests.map(({ profile, message }) => (
            <section
              key={profile.id}
              className="space-y-2 rounded border border-neutral-700 p-3"
            >
              {person(profile)}
              <p className="whitespace-pre-wrap wrap-anywhere text-sm">
                {message.text}
              </p>
              <div className="flex flex-wrap gap-2">
                {(["accept", "decline", "block"] as const).map((action) => (
                  <Button
                    key={action}
                    disabled={busy}
                    onClick={() => void act({ action, target: profile.id })}
                  >
                    {t(`members.${action}`)}
                  </Button>
                ))}
                {reportButton(profile, message)}
              </div>
            </section>
          ))}
          <h2 className="font-semibold">{t("members.conversations")}</h2>
          {!reply.conversations.length && (
            <p className="text-sm text-neutral-400">
              {t("members.noConversations")}
            </p>
          )}
          {reply.conversations.map((profile) => (
            <div key={profile.id}>
              <Button
                variant="ghost"
                onClick={() =>
                  setView({ kind: "conversation", target: profile.id })
                }
              >
                {profile.nickname}
              </Button>
            </div>
          ))}
        </>
      )}
      {reply?.kind === "conversation" && (
        <>
          {inline ? (
            <ChatHeader
              back={backToRoom}
              person={person(reply.profile)}
              actions={profileActions(reply.profile)}
            >
              {reply.profile.contact === "accepted" && (
                <p className="text-xs text-neutral-400">
                  {t("members.expiryExplanation")}
                </p>
              )}
            </ChatHeader>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2">
                  {person(reply.profile)}
                </div>
                {profileActions(reply.profile)}
              </div>
              {reply.profile.contact === "accepted" && (
                <p className="text-xs text-neutral-400">
                  {t("members.expiryExplanation")}
                </p>
              )}
            </div>
          )}
          <ul
            ref={restoreHistory}
            role="log"
            aria-label={t("dm.title", { name: reply.profile.nickname })}
            className={
              inline
                ? "flex min-h-40 flex-1 flex-col gap-3.5 pb-3 pt-8 [&>*]:shrink-0 [&>:first-child]:mt-auto"
                : "flex max-h-[45dvh] flex-col gap-3.5 overflow-y-auto pb-3 pt-8"
            }
          >
            {messages
              .filter(
                (message) =>
                  (!message.expiresAt ||
                    Date.parse(message.expiresAt) > clock) &&
                  reply.profile.pendingIntroduction === null,
              )
              .map((message) => messageBody(reply.profile, message))}
          </ul>
          {reply.profile.contact === "incoming" && !denied && (
            <div className="flex gap-2">
              {(["accept", "decline"] as const).map((action) => (
                <Button
                  key={action}
                  disabled={busy}
                  onClick={() =>
                    void act({
                      action,
                      target: reply.profile.id,
                    })
                  }
                >
                  {t(`members.${action}`)}
                </Button>
              ))}
            </div>
          )}
          {denied ? (
            blockedByMe !== null && (
              <div
                className={
                  inline
                    ? "sticky bottom-0 z-10 bg-neutral-950 pb-3 pt-2"
                    : undefined
                }
              >
                <Notice
                  role="alert"
                  tone="error"
                  className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2"
                >
                  <span>
                    {t(
                      blockedByMe ? "members.youBlocked" : "members.blockedBy",
                      { name: reply.profile.nickname },
                    )}
                  </span>
                  {blockedByMe && (
                    <Button
                      disabled={busy}
                      onClick={() =>
                        void act({
                          action: "unblock",
                          target: reply.profile.id,
                        })
                      }
                    >
                      {t("members.unblock")}
                    </Button>
                  )}
                </Notice>
              </div>
            )
          ) : reply.profile.contact === "none" ||
            reply.profile.contact === "accepted" ||
            reply.profile.pendingIntroduction !== null ? (
            <ConversationComposer
              key={
                inline
                  ? `${reply.profile.id}:${reply.profile.contact}:${reply.profile.pendingIntroduction !== null}`
                  : undefined
              }
              target={reply.profile.id}
              introduction={reply.profile.contact !== "accepted"}
              sentIntroduction={
                reply.profile.pendingIntroduction !== null
                  ? {
                      text: reply.profile.pendingIntroduction,
                      nickname: reply.profile.nickname,
                    }
                  : undefined
              }
              drafts={drafts}
              busy={busy}
              onSend={act}
            />
          ) : (
            reply.profile.contact !== "incoming" && (
              <div
                className={
                  inline
                    ? "sticky bottom-0 z-10 bg-neutral-950 pb-3 pt-2"
                    : undefined
                }
              >
                <Notice role="status" tone="neutral">
                  {t("members.contactUnavailable", {
                    name: reply.profile.nickname,
                  })}
                </Notice>
              </div>
            )
          )}
        </>
      )}
      {reply && "nextPage" in reply && (
        <div className="flex gap-2">
          {page > 1 && (
            <Button onClick={() => setPage(page - 1)}>
              {t("members.previous")}
            </Button>
          )}
          {reply.nextPage && (
            <Button onClick={() => setPage(page + 1)}>
              {t("members.next")}
            </Button>
          )}
        </div>
      )}
      {report && (
        <ReportDialog
          open
          intro={t("members.reportIntro", { name: report.profile.nickname })}
          submitLabel={t("members.reportAndBlock")}
          disclosure={t(
            simulated ? "admin.members.disclosure" : "members.reportDisclosure",
          )}
          onCancel={() => setReport(null)}
          onSubmit={async (reason, note) => {
            const success = await act({
              action: "report",
              target: report.profile.id,
              key: report.message.key,
              reason,
              ...(note ? { note } : {}),
            });
            if (success) {
              setReport(null);
              setView({ kind: "inbox", reported: report.profile.nickname });
              return { ok: true };
            }
            return { ok: false, error: "unavailable" };
          }}
        />
      )}
    </div>
  );
}

type MemberComposerProps = {
  target: string;
  introduction?: boolean;
  sentIntroduction?: { text: string; nickname: string };
  drafts: Map<string, Draft>;
  busy: boolean;
  onSend: (command: MemberCommand) => Promise<boolean>;
};

function MemberComposer({
  target,
  introduction = false,
  sentIntroduction,
  drafts,
  busy,
  onSend,
}: MemberComposerProps) {
  const { t } = useTranslation();
  const id = useId();
  const draftId = `${introduction ? "intro" : "message"}:${target}`;
  const [draft, setDraft] = useState<Draft>(
    () => drafts.get(draftId) ?? { text: "", key: crypto.randomUUID() },
  );
  const maximum = introduction
    ? MEMBER_INTRODUCTION_LIMIT
    : MEMBER_MESSAGE_LIMIT;
  const text = sentIntroduction?.text ?? draft.text;
  const change = (text: string) => {
    const value = { text, key: crypto.randomUUID() };
    drafts.set(draftId, value);
    setDraft(value);
  };
  return (
    <form
      className="space-y-2"
      onSubmit={async (event) => {
        event.preventDefault();
        if (!draft.text.trim() || busy || sentIntroduction) return;
        if (
          await onSend(
            introduction
              ? { action: "introduction", target, text: draft.text }
              : { action: "send", target, text: draft.text, key: draft.key },
          )
        )
          change("");
      }}
    >
      <label className="block text-sm">
        <span className={introduction ? "sr-only" : undefined}>
          {t(introduction ? "members.introduction" : "members.message")}
        </span>
        <textarea
          className={`${introduction ? "block p-3" : "mt-1 p-2"} min-h-24 w-full rounded border border-neutral-700 bg-neutral-900 text-sm disabled:resize-none disabled:cursor-not-allowed disabled:opacity-60`}
          aria-describedby={
            introduction && !sentIntroduction ? `${id}-hint` : undefined
          }
          maxLength={maximum}
          value={text}
          onChange={(event) => change(event.target.value)}
          placeholder={
            introduction ? t("members.introductionPlaceholder") : undefined
          }
          disabled={busy || Boolean(sentIntroduction)}
        />
      </label>
      {introduction && !sentIntroduction && (
        <p id={`${id}-hint`} className="text-xs text-neutral-400">
          {t("members.introductionExplanation")}
        </p>
      )}
      {sentIntroduction ? (
        <p
          role="status"
          className="ml-auto text-right text-sm text-neutral-400"
        >
          {t("members.introductionSent", {
            name: sentIntroduction.nickname,
          })}
        </p>
      ) : (
        <Button
          type="submit"
          variant="primary"
          loading={busy}
          disabled={!draft.text.trim()}
          aria-label={introduction ? t("members.sendIntroduction") : undefined}
        >
          {t("members.send")}
        </Button>
      )}
    </form>
  );
}

function MemberInlineComposer({
  target,
  introduction = false,
  sentIntroduction,
  drafts,
  busy,
  onSend,
}: MemberComposerProps) {
  const { t } = useTranslation();
  const id = useId();
  const draftId = `${target}:${introduction ? "intro" : "message"}`;
  const [initial] = useState<Draft>(() =>
    sentIntroduction
      ? { text: sentIntroduction.text, key: crypto.randomUUID() }
      : (drafts.get(draftId) ?? { text: "", key: crypto.randomUUID() }),
  );
  const editor = useRef<Editor | null>(null);
  const restored = useRef<Editor | null>(null);
  const base = useComposer(
    undefined,
    undefined,
    introduction ? MEMBER_INTRODUCTION_LIMIT : MEMBER_MESSAGE_LIMIT,
  );
  const baseAttach = base.attach;
  const attach = useCallback(
    (next: Editor | null) => {
      editor.current = next;
      baseAttach(next);
      if (!next || restored.current === next) return;
      restored.current = next;
      const lines = initial.text.split("\n");
      next.commands.setContent(
        initial.document ?? {
          type: "doc",
          content: [
            {
              type: "paragraph",
              content: lines.flatMap((line, index) => [
                ...(index ? [{ type: "hardBreak" }] : []),
                ...(line ? [{ type: "text", text: line }] : []),
              ]),
            },
          ],
        },
      );
    },
    [baseAttach, initial],
  );
  const composer = {
    ...base,
    attach,
    setText: (text: string, message = text) => {
      base.setText(text, message);
      if (!sentIntroduction) {
        const previous = drafts.get(draftId);
        drafts.set(draftId, {
          text: message,
          key: previous?.text === message ? previous.key : crypto.randomUUID(),
          document: editor.current?.getJSON(),
        });
      }
    },
  };
  return (
    <ComposerBar
      composer={composer}
      id={`member-message-${id}`}
      label={t(introduction ? "members.introduction" : "members.message")}
      descriptionId={
        introduction && !sentIntroduction ? `${id}-hint` : undefined
      }
      sendLabel={introduction ? t("members.sendIntroduction") : undefined}
      placeholder={t(
        introduction
          ? "members.introductionPlaceholder"
          : "room.messagePlaceholder",
      )}
      disabled={busy || Boolean(sentIntroduction)}
      actions={sentIntroduction ? <></> : undefined}
      above={
        sentIntroduction ? (
          <p role="status" className="text-sm text-neutral-400">
            {t("members.introductionSent", { name: sentIntroduction.nickname })}
          </p>
        ) : introduction ? (
          <p id={`${id}-hint`} className="text-xs text-neutral-400">
            {t("members.introductionExplanation")}
          </p>
        ) : undefined
      }
      onSubmit={async (event) => {
        event.preventDefault();
        const text = composer.message;
        if (!text || busy || sentIntroduction) return;
        const key = drafts.get(draftId)?.key ?? initial.key;
        if (
          await onSend(
            introduction
              ? { action: "introduction", target, text }
              : { action: "send", target, text, key },
          )
        ) {
          drafts.delete(draftId);
          base.clear();
        }
      }}
    />
  );
}

function ProfileEditor({
  profile,
  busy,
  onSave,
  onCancel,
  onChange,
}: {
  profile: MemberProfile;
  busy: boolean;
  onSave: (command: MemberCommand) => Promise<void>;
  onCancel: () => void;
  onChange?: () => void;
}) {
  const { t } = useTranslation();
  const [bio, setBio] = useState(profile.bio);
  const [interests, setInterests] = useState(profile.interests);
  const [languages, setLanguages] = useState(profile.languages);
  const [cityRegion, setCityRegion] = useState(profile.cityRegion);
  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        void onSave({
          action: "save-profile",
          bio,
          interests,
          languages,
          cityRegion,
        });
      }}
    >
      <label className="block text-sm">
        {t("members.bio")}
        <textarea
          className="mt-1 w-full rounded border border-neutral-700 bg-neutral-900 p-2"
          disabled={busy}
          maxLength={500}
          value={bio}
          onChange={(event) => {
            setBio(event.target.value);
            onChange?.();
          }}
        />
      </label>
      <p className="text-xs text-neutral-400">{bio.length}/500</p>
      <ProfileListField
        field="interests"
        value={interests}
        disabled={busy}
        onChange={(next) => {
          setInterests(next);
          onChange?.();
        }}
      />
      <ProfileListField
        field="languages"
        value={languages}
        disabled={busy}
        onChange={(next) => {
          setLanguages(next);
          onChange?.();
        }}
      />
      <label className="block text-sm">
        {t("members.cityRegion")}
        <input
          className="mt-1 w-full rounded border border-neutral-700 bg-neutral-900 p-2"
          disabled={busy}
          maxLength={80}
          value={cityRegion}
          onChange={(event) => {
            setCityRegion(event.target.value);
            onChange?.();
          }}
        />
      </label>
      <div className="flex gap-2">
        <Button type="submit" variant="primary" loading={busy}>
          {t("members.save")}
        </Button>
        <Button disabled={busy} onClick={onCancel}>
          {t("members.cancel")}
        </Button>
      </div>
    </form>
  );
}
