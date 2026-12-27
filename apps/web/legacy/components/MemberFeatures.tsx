import { Mail } from "lucide-react";
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import type { MemberReply } from "../../../../shared/memberProtocol.mjs";
import type { MessageRetention } from "../../../../shared/messageRetention.mjs";
import type { TypingApi } from "../chat/useTyping";
import { useTranslation } from "react-i18next";
import { memberAction, type MemberRequest } from "../memberApi";
import { transitionChat } from "../chatTransition";
import type { MemberSimulation } from "../memberSimulation";
import { Button } from "./Button";
import {
  MemberFeaturesContext as Context,
  useMemberFeatures,
  type MemberDraft as Draft,
  type MemberView as View,
} from "./memberFeaturesContext";
import { MemberOverlay, MemberOverlayContent } from "./MemberOverlay";
export { useMemberFeatures } from "./memberFeaturesContext";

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
  ready = true,
  initialInboxOpen = false,
  onInboxChange,
  onConversationMissing,
  onOpenOwnProfile,
  onOpenOverlay,
  onMutePerson,
  ownId,
  inRoom = false,
  guest = false,
  retention,
  typing,
  children,
}: {
  token: string | null;
  identity?: string | null;
  simulation?: MemberSimulation | null;
  simulationFavoritesOnly?: boolean;
  ready?: boolean;
  initialInboxOpen?: boolean;
  onInboxChange?: (open: boolean) => void;
  onConversationMissing?: () => void;
  onOpenOwnProfile?: () => void;
  onOpenOverlay?: () => void;
  onMutePerson?: (target: string, muted: boolean) => void;
  ownId?: string;
  inRoom?: boolean;
  // The token stands in for a guest, whose conversations last only as long as the session.
  guest?: boolean;
  retention?: {
    value: MessageRetention;
    status: "loading" | "saving" | "saved" | "load-error" | "save-error";
  };
  typing?: TypingApi;
  children: ReactNode;
}) {
  const revision = useSyncExternalStore(
    simulation?.subscribe ?? subscribeNone,
    simulation?.snapshot ?? zero,
    zero,
  );
  const enabled = Boolean(token || simulation);
  const retentionValue = retention?.value;
  const retentionStatus = retention?.status;
  const [chatsRevision, setChatsRevision] = useState(0);
  const [favoritesRevision, setFavoritesRevision] = useState(0);
  const request = useCallback<MemberRequest>(
    async (command, signal) => {
      if (command.action === "send" || command.action === "introduction") {
        if (retentionStatus && retentionStatus !== "saved")
          throw new Error("message_retention_unavailable");
        if (retentionValue) command = { ...command, retention: retentionValue };
      }
      let result;
      if (simulation) {
        result = await simulation.request(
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
      } else {
        if (!token) throw new Error("invalid_token");
        result = await memberAction(token, command, signal);
      }
      if (
        [
          "introduction",
          "send",
          "accept",
          "decline",
          "reopen",
          "block",
          "unblock",
          "report-person",
          "withdraw-person-report",
          "hide-chat",
          "read",
        ].includes(command.action)
      )
        setChatsRevision((value) => value + 1);
      if (
        ["block", "report-person", "report", "decline", "reopen"].includes(
          command.action,
        )
      )
        setFavoritesRevision((value) => value + 1);
      return result;
    },
    [simulation, token, retentionStatus, retentionValue],
  );
  const [view, setView] = useState<View | null>(null);
  const [conversationLoad, setConversationLoad] = useState<{
    target: string;
    reply: MemberReply | Error;
  } | null>(null);
  const conversationRequest = useRef<AbortController | null>(null);
  const restoreInbox = useRef(initialInboxOpen);
  // On by default: fake people must go through the same approval flow as real ones.
  const [simulationActive, setSimulationActive] = useState(true);
  const [unread, setUnread] = useState(0);
  const [mutedPeople, setMutedPeople] = useState<string[]>([]);
  const syncMutedPeople = useEffectEvent(() => {
    for (const target of mutedPeople) onMutePerson?.(target, true);
  });
  useEffect(() => {
    syncMutedPeople();
  }, [inRoom, mutedPeople]);
  const [error, setError] = useState<string | null>(null);
  const drafts = useRef(new Map<string, Draft>());
  const [previousIdentity, setPreviousIdentity] = useState(identity);
  const [previousInRoom, setPreviousInRoom] = useState(inRoom);
  if (inRoom !== previousInRoom) {
    setPreviousInRoom(inRoom);
    if (
      !inRoom &&
      (view?.kind === "conversation" ||
        (view?.kind === "profile" && view.returnTo))
    )
      setView(null);
  }
  const resetVersion = simulation?.resetVersion ?? 0;
  const [previousReset, setPreviousReset] = useState(resetVersion);
  if (resetVersion !== previousReset) {
    setPreviousReset(resetVersion);
    setConversationLoad(null);
    drafts.current.clear();
    if (simulation && view)
      setView(
        view.kind === "inbox" && !simulationFavoritesOnly
          ? { kind: "inbox" }
          : null,
      );
  }
  if (identity !== previousIdentity) {
    setPreviousIdentity(identity);
    setConversationLoad(null);
    setView(null);
    setSimulationActive(true);
    setUnread(0);
    setMutedPeople([]);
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
    conversationRequest.current?.abort();
    if (next?.kind === "profile" && next.target === "self") {
      openProfile("self");
    } else {
      const currentTarget =
        view?.kind === "conversation"
          ? view.target
          : view?.kind === "profile"
            ? view.returnTo?.target
            : undefined;
      const nextTarget =
        next?.kind === "conversation"
          ? next.target
          : next?.kind === "profile"
            ? next.returnTo?.target
            : undefined;
      if (inRoom && currentTarget !== nextTarget) {
        if (nextTarget) {
          if (simulation && !simulation.isMember(nextTarget)) {
            onConversationMissing?.();
            navigate(null);
            return;
          }
          const controller = new AbortController();
          conversationRequest.current = controller;
          const load = async () => {
            let reply: MemberReply | Error;
            try {
              reply = await request(
                { action: "conversation", target: nextTarget, page: 1 },
                controller.signal,
              );
            } catch (failure) {
              if (controller.signal.aborted) return;
              if (
                failure instanceof Error &&
                failure.message === "member_not_found"
              ) {
                onConversationMissing?.();
                navigate(null);
                return;
              }
              reply =
                failure instanceof Error ? failure : new Error("unavailable");
            }
            if (controller.signal.aborted) return;
            transitionChat(true, () => {
              setConversationLoad({ target: nextTarget, reply });
              setView(next);
            });
          };
          void load();
        } else {
          transitionChat(false, () => {
            setConversationLoad(null);
            setView(next);
          });
        }
      } else setView(next);
    }
  };
  const notifyOverlayOpen = useEffectEvent(() => onOpenOverlay?.());
  const notifyInboxChange = useEffectEvent((open: boolean) =>
    onInboxChange?.(open),
  );
  useEffect(() => {
    if (!ready) return;
    if (restoreInbox.current) {
      if (enabled && view?.kind !== "inbox") {
        setView({ kind: "inbox" });
        return;
      }
      restoreInbox.current = false;
    }
    notifyInboxChange(enabled && view?.kind === "inbox");
  }, [ready, enabled, view]);
  useEffect(() => {
    if (view) notifyOverlayOpen();
  }, [view]);
  const openInbox = useCallback(() => {
    if (simulation) setSimulationActive(true);
    setView({ kind: "inbox" });
  }, [simulation]);
  const openConversation = (target: string) => {
    if (simulation) setSimulationActive(true);
    navigate({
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
  useEffect(
    () => () => conversationRequest.current?.abort(),
    [identity, resetVersion, inRoom, request, view],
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
        let mutedUnread = 0;
        if (mutedPeople.length) {
          let page = 1;
          let more = true;
          while (more) {
            const inbox = await request(
              { action: "inbox", page },
              controller.signal,
            );
            if (inbox.kind !== "inbox") throw new Error("unavailable");
            mutedUnread += inbox.requests.filter(({ profile }) =>
              mutedPeople.includes(profile.id),
            ).length;
            mutedUnread += inbox.conversations.reduce(
              (total, profile) =>
                total + (mutedPeople.includes(profile.id) ? profile.unread : 0),
              0,
            );
            more = inbox.nextPage;
            page += 1;
          }
        }
        if (controller.signal.aborted) return;
        setUnread(Math.max(0, result.count - mutedUnread));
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
  }, [request, revision, chatsRevision, enabled, mutedPeople]);
  return (
    <Context
      value={
        enabled
          ? {
              openProfile,
              openConversation,
              closeConversation: () => navigate(null),
              conversationTarget:
                inlineConversation?.kind === "conversation"
                  ? inlineConversation.target
                  : null,
              conversation:
                inlineConversation?.kind === "conversation" ? (
                  <MemberOverlayContent
                    key={`conversation:${inlineConversation.target}:${resetVersion}`}
                    request={request}
                    initialReply={
                      conversationLoad?.target === inlineConversation.target
                        ? conversationLoad.reply
                        : undefined
                    }
                    revision={revision}
                    simulated={Boolean(simulation)}
                    view={inlineConversation}
                    setView={navigate}
                    drafts={drafts.current}
                    inline
                    typing={simulation ? undefined : typing}
                  />
                ) : null,
              openInbox,
              openBlocked,
              request,
              revision,
              chatsRevision,
              unread,
              mutedPeople,
              setMuted: (target, muted) => {
                onMutePerson?.(target, muted);
                setMutedPeople((previous) =>
                  muted
                    ? previous.includes(target)
                      ? previous
                      : [...previous, target]
                    : previous.filter((id) => id !== target),
                );
              },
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
