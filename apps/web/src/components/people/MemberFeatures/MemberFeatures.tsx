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
import {
  SIDEBAR_UNREAD_EXACT_LIMIT,
  type MemberReply,
} from "../../../../../../shared/memberProtocol.mjs";
import type { MessageRetention } from "../../../../../../shared/messageRetention.mjs";
import type { TypingApi } from "../../../chat/useTyping";
import { memberAction, type MemberRequest } from "../../../memberApi";
import { transitionChat } from "../../../chatTransition";
import type { MemberSimulation } from "../../../memberSimulation";
import {
  MemberFeaturesContext as Context,
  type MemberDraft as Draft,
  type MemberView as View,
} from "./memberFeaturesContext";
import {
  MemberOverlay,
  MemberOverlayContent,
} from "../MemberOverlay/MemberOverlay";
export { useMemberFeatures } from "./memberFeaturesContext";

const subscribeNone = () => () => {};

const zero = () => 0;

const OWN_PROFILE: View = { kind: "profile", target: "self" };

const GUEST_ID =
  /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;

export function MemberFeaturesProvider({
  token,
  staffProfile = false,
  staffToken,
  identity = token,
  simulation = null,
  simulationFavoritesOnly = false,
  onConversationMissing,
  onConversationOpen,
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
  staffProfile?: boolean;
  staffToken?: string;
  identity?: string | null;
  simulation?: MemberSimulation | null;
  simulationFavoritesOnly?: boolean;
  onConversationMissing?: () => void;
  onConversationOpen?: () => void;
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
  const memberEnabled = Boolean(token || simulation);
  const enabled = memberEnabled || staffProfile;
  const retentionValue = retention?.value;
  const retentionStatus = retention?.status;
  const credentials = useRef({ token, staffToken, simulation });
  credentials.current = { token, staffToken, simulation };
  const [chatsRevision, setChatsRevision] = useState(0);
  const [favoritesRevision, setFavoritesRevision] = useState(0);
  const [ownProfileRevision, setOwnProfileRevision] = useState(0);
  const request = useCallback<MemberRequest>(
    async (command, signal) => {
      const isCurrent = () =>
        credentials.current.token === token &&
        credentials.current.staffToken === staffToken &&
        credentials.current.simulation === simulation;
      // Closing views can retain a request from the previous session.
      if (!isCurrent() || signal?.aborted)
        throw new DOMException("The member request was aborted.", "AbortError");
      if (command.action === "send" || command.action === "introduction") {
        if (retentionStatus && retentionStatus !== "saved")
          throw new Error("message_retention_unavailable");
        if (retentionValue) command = { ...command, retention: retentionValue };
      }
      let result;
      if (
        staffProfile &&
        (command.action === "save-profile" ||
          command.action === "save-gallery" ||
          ((command.action === "profile" || command.action === "gallery") &&
            command.target === "self"))
      ) {
        if (!staffToken) throw new Error("invalid_token");
        result = await memberAction(staffToken, command, signal);
      } else if (simulation) {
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
      if (!isCurrent() || signal?.aborted)
        throw new DOMException("The member request was aborted.", "AbortError");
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
    [
      simulation,
      token,
      staffProfile,
      staffToken,
      retentionStatus,
      retentionValue,
    ],
  );
  const [view, setView] = useState<View | null>(null);
  const [conversationLoad, setConversationLoad] = useState<{
    target: string;
    reply: MemberReply | Error;
  } | null>(null);
  const conversationRequest = useRef<AbortController | null>(null);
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
    if (simulation && view) setView(null);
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
          onConversationOpen?.();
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
            transitionChat(() => {
              setConversationLoad({ target: nextTarget, reply });
              setView(next);
            });
          };
          void load();
        } else {
          transitionChat(() => {
            setConversationLoad(null);
            setView(next);
          });
        }
      } else setView(next);
    }
  };
  const notifyOverlayOpen = useEffectEvent(() => onOpenOverlay?.());
  useEffect(() => {
    if (view) notifyOverlayOpen();
  }, [view]);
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
    if (!memberEnabled) {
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
        let unread = 0;
        let page = 1;
        let more = true;
        while (more && unread <= SIDEBAR_UNREAD_EXACT_LIMIT) {
          const result = await request(
            {
              action: "private-chats",
              page,
              cappedUnread: true,
              pauseSaturatedPreviews: true,
            },
            controller.signal,
          );
          if (result.kind !== "private-chats") throw new Error("unavailable");
          unread += result.chats.reduce(
            (total, chat) =>
              total +
              (mutedPeople.includes(chat.profile.id) ? 0 : (chat.unread ?? 0)),
            0,
          );
          more = result.nextPage;
          page += 1;
        }
        if (controller.signal.aborted) return;
        setUnread(Math.min(SIDEBAR_UNREAD_EXACT_LIMIT + 1, unread));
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
  }, [request, revision, chatsRevision, memberEnabled, mutedPeople]);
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
              profileOnly: !memberEnabled,
              ownProfile: (facts) => (
                <MemberOverlayContent
                  key={`${resetVersion}:${ownProfileRevision}`}
                  request={request}
                  revision={revision}
                  simulated={Boolean(simulation)}
                  view={OWN_PROFILE}
                  setView={navigate}
                  drafts={drafts.current}
                  embedded
                  editableOwner={false}
                  embeddedFacts={facts}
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
                  onProfileSaved={() =>
                    setOwnProfileRevision((value) => value + 1)
                  }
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
