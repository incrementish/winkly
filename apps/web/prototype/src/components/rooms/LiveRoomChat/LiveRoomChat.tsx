import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { Compass, PanelRightClose, Send, UsersRound } from "lucide-react";
import { useTranslation } from "react-i18next";

import type { Room } from "../../../../../legacy/api";
import type {
  ActionResult,
  ReportReason,
  Session,
} from "../../../../../legacy/chat/types";
import { timeline } from "../../../../../legacy/chat/roomEvents";
import { memberAction } from "../../../../../legacy/memberApi";
import { loadDirect, loadSession } from "../../../../../legacy/session";
import type { LiveRoom, MultiRoomState } from "../../../chat/multiRoomClient";
import { MessageActions } from "../../chat/MessageActions/MessageActions";
import { MessageBubble } from "../../chat/MessageBubble/MessageBubble";
import { MessageList } from "../../chat/MessageList/MessageList";
import { MessageReactions } from "../../chat/MessageReactions/MessageReactions";
import { MessageRow } from "../../chat/MessageRow/MessageRow";
import { MessageContent } from "../../chat/MessageText/MessageContent";
import { ConversationHeader } from "../../chat/ConversationHeader/ConversationHeader";
import { Conversation } from "../../layout/Conversation/Conversation";
import { Sidebar } from "../../layout/Sidebar/Sidebar";
import { SidebarContent } from "../../layout/SidebarContent/SidebarContent";
import { SidebarHeading } from "../../layout/SidebarHeading/SidebarHeading";
import { SidebarListEmpty } from "../../layout/SidebarList/SidebarList";
import { SidebarListItem } from "../../layout/SidebarListItem/SidebarListItem";
import { Avatar } from "../../people/Avatar/Avatar";
import { MessageAvatar } from "../../people/Avatar/MessageAvatar";
import { RoomMembersSidebar } from "../../people/RoomMembersSidebar/RoomMembersSidebar";
import { IconButton } from "../../ui/IconButton/IconButton";
import { LiveReportDialog, type LiveReportSelection } from "./LiveReportDialog";

const reportableTarget =
  /^(m-[a-f0-9]{32}|[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/;

export function LiveRoomSidebar({
  hidden,
  active,
  rooms,
  names,
  onBrowse,
  onOpen,
}: {
  hidden: boolean;
  active: string | null;
  rooms: Record<string, LiveRoom>;
  names: Record<string, Room>;
  onBrowse: () => void;
  onOpen: (slug: string) => void;
}) {
  const { t } = useTranslation("prototype");
  return (
    <Sidebar>
      <aside
        id="chat-sidebar"
        className={`transition-sidebar-margin duration-240 ease-sidebar motion-reduce:transition-none chat-mobile:ml-0 chat-mobile:[.show-chat_&]:hidden chat-mobile:[.sidebar-collapsed:not(.show-chat)_&]:flex ${hidden ? "-ml-sidebar" : ""}`}
        aria-label={t("chats")}
        aria-hidden={hidden}
        inert={hidden}
      >
        <SidebarHeading>
          <h1>{t("chats")}</h1>
          <button
            type="button"
            className="browse-rooms-button inline-flex items-center gap-inline-compact rounded-lg border-0 bg-surface-tab px-inline-loose py-2 text-label! font-semibold! text-text-tab hover:bg-surface-hover"
            onClick={onBrowse}
          >
            <Compass size={16} aria-hidden="true" />
            {t("rooms")}
          </button>
        </SidebarHeading>
        <SidebarContent>
          {Object.values(rooms).map((room) => (
            <SidebarListItem
              key={room.slug}
              id={room.slug}
              name={names[room.slug]?.name ?? room.slug}
              avatar={<Avatar kind="room" color="lavender" />}
              summary={
                room.joined
                  ? t("here", { count: room.members.length })
                  : t("liveRoomDisconnected")
              }
              selected={active === room.slug}
              onOpen={() => onOpen(room.slug)}
            />
          ))}
          {Object.keys(rooms).length === 0 && (
            <SidebarListEmpty>{t("noChats")}</SidebarListEmpty>
          )}
        </SidebarContent>
      </aside>
    </Sidebar>
  );
}

export function LiveRoomChat({
  room,
  name,
  theme,
  session,
  accountToken,
  showMovements,
  ownGuestIds,
  status,
  connectionError,
  draft,
  onDraftChange,
  membersOpen,
  onMembersOpen,
  onBrowse,
  onLeave,
  onSend,
  onReact,
  onReportMessages,
  onBlockedIdsChange,
}: {
  room: LiveRoom;
  name: string;
  theme: string;
  session: Session | null;
  accountToken?: string;
  showMovements: boolean;
  ownGuestIds: string[];
  status: MultiRoomState["status"];
  connectionError?: string;
  draft: string;
  onDraftChange: (value: string) => void;
  membersOpen: boolean;
  onMembersOpen: (open: boolean) => void;
  onBrowse: () => void;
  onLeave: () => Promise<ActionResult>;
  onSend: (text: string) => Promise<ActionResult>;
  onReact: (messageId: string, emoji: string) => Promise<ActionResult>;
  onReportMessages: (
    slug: string,
    ids: string[],
    reason: ReportReason,
    note: string | undefined,
    key: string,
  ) => Promise<ActionResult>;
  onBlockedIdsChange: (ids: string[] | null) => void;
}) {
  const { t, i18n } = useTranslation("prototype");
  const [error, setError] = useState<string | null>(null);
  const [reactionError, setReactionError] = useState<{
    slug: string;
    error: string;
  } | null>(null);
  const [pendingReactions, setPendingReactions] = useState<string[]>([]);
  const reactingRef = useRef(new Set<string>());
  const [busy, setBusy] = useState(false);
  const [reporting, setReporting] = useState<LiveReportSelection | null>(null);
  const [safetyRevision, setSafetyRevision] = useState(0);
  const [blockedIds, setBlockedIds] = useState<string[] | null>(null);
  const updateBlockedIds = useCallback(
    (ids: string[] | null) => {
      setBlockedIds(ids);
      onBlockedIdsChange(ids);
    },
    [onBlockedIdsChange],
  );
  const viewportRef = useRef<HTMLElement | null>(null);
  const stickToBottom = useRef(true);
  const disabled = status !== "connected" || !room.joined;
  const credential =
    session?.role === "guest" && session.resumeSecret
      ? `guest:${session.guestId}.${session.resumeSecret}`
      : session?.role === "member"
        ? accountToken
        : undefined;

  useEffect(() => {
    setReporting(null);
  }, [session?.guestId]);

  function reportPerson(target: string, nickname: string, selected?: string) {
    if (!credential || disabled) return;
    setReporting({
      target,
      name: nickname,
      roomSlug: room.slug,
      candidates: room.messages
        .filter((message) => message.guestId === target && !message.banned)
        .map((message) => ({
          kind: "room",
          roomSlug: room.slug,
          key: message.id,
          text: message.text,
          sentAt: message.sentAt,
        })),
      ...(selected ? { selected } : {}),
    });
  }

  useEffect(() => {
    setError(null);
    stickToBottom.current = true;
  }, [room.slug]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (viewport && stickToBottom.current)
      viewport.scrollTop = viewport.scrollHeight;
  }, [
    room.slug,
    room.messages.length,
    room.events.length,
    showMovements,
    blockedIds,
  ]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const update = () => {
      stickToBottom.current =
        viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight < 40;
    };
    viewport.addEventListener("scroll", update);
    return () => viewport.removeEventListener("scroll", update);
  }, [room.slug]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled || busy || !draft.trim()) return;
    setBusy(true);
    stickToBottom.current = true;
    const result = await onSend(draft);
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setError(null);
    onDraftChange("");
    stickToBottom.current = true;
  }

  async function leave() {
    if (busy) return;
    setBusy(true);
    const result = await onLeave();
    setBusy(false);
    if (!result.ok) setError(result.error);
  }

  async function react(messageId: string, emoji: string) {
    const slug = room.slug;
    const key = `${slug}:${messageId}`;
    if (disabled || reactingRef.current.has(key)) return;
    reactingRef.current.add(key);
    setPendingReactions((current) => [...current, key]);
    const result = await onReact(messageId, emoji);
    reactingRef.current.delete(key);
    setPendingReactions((current) => current.filter((item) => item !== key));
    setReactionError(result.ok ? null : { slug, error: result.error });
  }

  const shownError =
    (reactionError?.slug === room.slug ? reactionError.error : null) ??
    error ??
    room.error ??
    connectionError;
  const errorLabel =
    shownError === "room_limit"
      ? t("liveRoomLimit")
      : shownError
        ? t(`errors.${shownError}`, {
            ns: "media",
            defaultValue: t("errors.connection", { ns: "media" }),
          })
        : null;

  return (
    <>
      <Conversation>
        <section className="flex min-h-0 flex-1 flex-col" aria-label={name}>
          <ConversationHeader
            title={name}
            roomTitle={t("liveRooms")}
            roomTheme={theme}
            favorite={false}
            muted={false}
            blocked={false}
            reported={false}
            searching={false}
            backToRoom={false}
            onBack={onBrowse}
            avatar={<Avatar kind="room" color="lavender" theme={theme} />}
            search={null}
            actions={
              <button
                type="button"
                className="rounded-option border-0 bg-surface-tab px-3 py-2 text-label text-text-tab hover:bg-surface-hover disabled:opacity-50"
                onClick={() => void leave()}
                disabled={disabled || busy}
              >
                {t("liveRoomLeave")}
              </button>
            }
            membersToggle={
              <IconButton>
                <button
                  type="button"
                  aria-label={t(
                    membersOpen ? "collapseMembers" : "roomMembers",
                  )}
                  aria-controls="room-members-sidebar"
                  aria-expanded={membersOpen}
                  onClick={() => onMembersOpen(!membersOpen)}
                >
                  {membersOpen ? (
                    <PanelRightClose size={20} />
                  ) : (
                    <UsersRound size={20} />
                  )}
                </button>
              </IconButton>
            }
          />
          {disabled && (
            <p role="status" className="px-4 py-2 text-label text-text-muted">
              {t(
                status === "reconnecting"
                  ? "liveRoomReconnecting"
                  : "liveRoomDisconnected",
              )}
            </p>
          )}
          <MessageList name={name} viewportRef={viewportRef}>
            {timeline(
              room.messages,
              showMovements && blockedIds
                ? room.events.filter(
                    (event) => !blockedIds.includes(event.guestId),
                  )
                : [],
            ).map((item) => {
              if (item.kind === "event") {
                const event = item.event;
                const own =
                  event.guestId === session?.guestId ||
                  ownGuestIds.includes(event.guestId);
                return (
                  <p
                    key={`event:${event.id}`}
                    className="self-center text-label text-text-muted"
                  >
                    {t(
                      own
                        ? event.event === "joined"
                          ? "room.youJoined"
                          : "room.youLeft"
                        : event.event === "joined"
                          ? "room.joined"
                          : "room.left",
                      { ns: "media", name: event.nickname },
                    )}
                  </p>
                );
              }
              if (item.kind !== "message") return null;
              const { message } = item;
              const own =
                message.guestId !== "" &&
                (message.guestId === session?.guestId ||
                  ownGuestIds.includes(message.guestId));
              const ownReactions =
                message.reactions
                  ?.filter((reaction) =>
                    reaction.users.some(
                      (person) => person.guestId === session?.guestId,
                    ),
                  )
                  .map((reaction) => reaction.emoji) ?? [];
              const receivedReactions =
                message.reactions?.flatMap((reaction) =>
                  reaction.users
                    .filter((person) => person.guestId !== session?.guestId)
                    .map((person) => ({
                      id: person.guestId,
                      author: person.nickname,
                      emoji: reaction.emoji,
                    })),
                ) ?? [];
              const time = new Date(message.sentAt);
              const timeLabel = Number.isNaN(time.getTime())
                ? message.sentAt
                : time.toLocaleTimeString(i18n.language, {
                    hour: "2-digit",
                    minute: "2-digit",
                  });
              const pending = pendingReactions.includes(
                `${room.slug}:${message.id}`,
              );
              return (
                <MessageRow
                  key={message.id}
                  messageId={message.id}
                  own={own}
                  avatar={
                    <MessageAvatar>
                      {message.nickname.slice(0, 1).toUpperCase()}
                    </MessageAvatar>
                  }
                  sender={
                    !own && !message.banned ? message.nickname : undefined
                  }
                  reactions={
                    <MessageReactions
                      received={receivedReactions}
                      own={ownReactions}
                      readOnly={disabled || pending}
                      tabIndex={0}
                      onRemove={(emoji) => void react(message.id, emoji)}
                    />
                  }
                >
                  <MessageBubble
                    own={own}
                    tabIndex={message.banned ? undefined : 0}
                    describedBy={`live-sent-at-${message.id}`}
                  >
                    {message.banned ? (
                      t(
                        message.hidden
                          ? "room.hiddenMessage"
                          : "room.bannedMessage",
                        { ns: "media" },
                      )
                    ) : (
                      <MessageContent
                        text={message.text}
                        people={message.mentions ?? []}
                        labelForPerson={(id) =>
                          message.mentions?.find(
                            (person) => person.guestId === id,
                          )?.nickname ?? id
                        }
                      />
                    )}
                  </MessageBubble>
                  <MessageActions
                    time={timeLabel}
                    timeId={`live-sent-at-${message.id}`}
                    own={own}
                    readOnly={disabled || !!message.banned}
                    allowOwnReaction
                    disabled={pending}
                    tabIndex={0}
                    reactions={ownReactions}
                    onToggleReaction={(emoji) => void react(message.id, emoji)}
                    onReport={
                      credential &&
                      !disabled &&
                      !message.banned &&
                      message.role !== "moderator" &&
                      reportableTarget.test(message.guestId)
                        ? () =>
                            reportPerson(
                              message.guestId,
                              message.nickname,
                              message.id,
                            )
                        : undefined
                    }
                  />
                </MessageRow>
              );
            })}
          </MessageList>
          {errorLabel && (
            <p role="alert" className="px-4 py-2 text-label text-dialog-error">
              {errorLabel}
            </p>
          )}
          <form
            className="composer flex items-center gap-2 border-0 border-t border-solid border-border-divider px-4 py-2.5 chat-mobile:px-3 chat-mobile:pb-safe-area-mobile"
            onSubmit={(event) => void submit(event)}
          >
            <label htmlFor="live-room-message" className="sr-only">
              {t("messagePerson", { name })}
            </label>
            <textarea
              id="live-room-message"
              className="min-w-0 flex-1 resize-none rounded-option border border-solid border-border-default bg-surface-base px-3 py-2 text-body text-text-primary"
              rows={1}
              maxLength={500}
              value={draft}
              disabled={disabled || busy}
              placeholder={t("messagePlaceholder")}
              onChange={(event) => onDraftChange(event.target.value)}
              onKeyDown={(event) => {
                if (
                  event.key === "Enter" &&
                  !event.shiftKey &&
                  !event.ctrlKey &&
                  !event.metaKey &&
                  !event.altKey &&
                  !event.nativeEvent.isComposing
                ) {
                  event.preventDefault();
                  event.currentTarget.form?.requestSubmit();
                }
              }}
            />
            <button
              type="submit"
              className="grid size-control place-items-center border-0 bg-transparent text-attachment-accent disabled:opacity-40"
              disabled={disabled || busy || !draft.trim()}
              aria-label={t("sendMessage")}
            >
              <Send size={20} />
            </button>
          </form>
        </section>
      </Conversation>
      <RoomMembersSidebar
        open={membersOpen}
        theme={theme}
        onClose={() => onMembersOpen(false)}
      >
        <LiveRoomPeople
          key={session?.guestId}
          room={room}
          session={session}
          accountToken={accountToken}
          ownGuestIds={ownGuestIds}
          disabled={disabled}
          refreshKey={safetyRevision}
          onReport={reportPerson}
          onBlockedChange={updateBlockedIds}
        />
      </RoomMembersSidebar>
      {reporting && credential && (
        <LiveReportDialog
          key={`${session?.guestId}:${reporting.target}:${reporting.roomSlug}`}
          selection={reporting}
          credential={credential}
          reportMessages={onReportMessages}
          onChanged={() => setSafetyRevision((value) => value + 1)}
          onClose={() => setReporting(null)}
        />
      )}
    </>
  );
}

type BlockedPerson = { id: string; nickname: string };

async function loadBlockedPeople(credential: string, signal?: AbortSignal) {
  const people: BlockedPerson[] = [];
  let page = 1;
  let more = true;
  while (more) {
    const result = await memberAction(
      credential,
      { action: "blocked", page },
      signal,
    );
    if (result.kind !== "blocked") throw new Error("unavailable");
    people.push(...result.people.map(({ profile }) => profile));
    more = result.nextPage;
    page += 1;
  }
  return people;
}

function LiveRoomPeople({
  room,
  session,
  accountToken,
  ownGuestIds,
  disabled,
  refreshKey,
  onReport,
  onBlockedChange,
}: {
  room: LiveRoom;
  session: Session | null;
  accountToken?: string;
  ownGuestIds: string[];
  disabled: boolean;
  refreshKey: number;
  onReport: (target: string, name: string) => void;
  onBlockedChange: (ids: string[] | null) => void;
}) {
  const { t } = useTranslation("prototype");
  const credential =
    session?.role === "guest" && session.resumeSecret
      ? `guest:${session.guestId}.${session.resumeSecret}`
      : session?.role === "member"
        ? accountToken
        : undefined;
  const [blocked, setBlocked] = useState<BlockedPerson[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    onBlockedChange(null);
    if (!credential) {
      if (session?.role === "moderator") {
        onBlockedChange(
          loadSession()?.resume?.guestId === session.guestId
            ? loadDirect().blockedIds
            : [],
        );
      }
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setLoadError(false);
    void loadBlockedPeople(credential, controller.signal)
      .then((people) => {
        if (!controller.signal.aborted) {
          setBlocked(people);
          onBlockedChange(people.map((person) => person.id));
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoadError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [
    credential,
    session?.guestId,
    session?.role,
    revision,
    refreshKey,
    onBlockedChange,
  ]);

  async function changeBlock(target: string, action: "block" | "unblock") {
    if (!credential || disabled || busy || loading || loadError) return;
    setBusy(true);
    setError(null);
    try {
      const result = await memberAction(credential, { action, target });
      if (result.kind !== "ok") throw new Error("unavailable");
      setLoading(true);
      onBlockedChange(null);
      try {
        const people = await loadBlockedPeople(credential);
        setBlocked(people);
        onBlockedChange(people.map((person) => person.id));
      } catch {
        setLoadError(true);
      } finally {
        setLoading(false);
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "unavailable");
    } finally {
      setBusy(false);
    }
  }

  const canChange =
    !!credential && !disabled && !busy && !loading && !loadError;
  return (
    <div className="space-y-4 p-3">
      <section aria-label={t("livePeopleOnline")}>
        <h3 className="text-label font-bold text-text-muted">
          {t("livePeopleOnline")}
        </h3>
        <ul className="m-0 list-none p-0">
          {room.members.map((person) => {
            const isBlocked = blocked.some(
              (entry) => entry.id === person.guestId,
            );
            const canBlock =
              credential &&
              person.role !== "moderator" &&
              person.guestId !== session?.guestId &&
              !ownGuestIds.includes(person.guestId) &&
              reportableTarget.test(person.guestId);
            return (
              <li
                key={person.guestId}
                className="flex items-center justify-between gap-2 py-2 text-body"
              >
                <span>{person.nickname}</span>
                {canBlock && (
                  <span className="flex items-center gap-2">
                    {isBlocked ? (
                      <span className="text-label text-text-muted">
                        {t("blocked")}
                      </span>
                    ) : (
                      <button
                        type="button"
                        className="rounded-option border-0 bg-surface-tab px-3 py-2 text-label text-text-tab hover:bg-surface-hover disabled:opacity-50"
                        disabled={!canChange}
                        aria-label={t("liveBlockPerson", {
                          name: person.nickname,
                        })}
                        onClick={() =>
                          void changeBlock(person.guestId, "block")
                        }
                      >
                        {t("block")}
                      </button>
                    )}
                    <button
                      type="button"
                      className="rounded-option border-0 bg-surface-tab px-3 py-2 text-label text-text-tab hover:bg-surface-hover disabled:opacity-50"
                      disabled={disabled}
                      aria-label={t("liveReportPerson", {
                        name: person.nickname,
                      })}
                      onClick={() => onReport(person.guestId, person.nickname)}
                    >
                      {t("reportPerson")}
                    </button>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </section>
      <section aria-label={t("livePeopleRecent")}>
        <h3 className="text-label font-bold text-text-muted">
          {t("livePeopleRecent")}
        </h3>
        {room.recentError && (
          <p role="alert" className="text-label text-dialog-error">
            {t("livePeopleRecentError")}
          </p>
        )}
        <ul className="m-0 list-none p-0">
          {room.recent
            .filter(
              (person) =>
                !room.members.some(
                  (member) => member.guestId === person.guestId,
                ),
            )
            .map((person) => (
              <li
                key={person.guestId}
                className="py-2 text-body text-text-muted"
              >
                {person.nickname}
              </li>
            ))}
        </ul>
      </section>
      {credential && (
        <section aria-label={t("liveBlockedPeople")}>
          <h3 className="text-label font-bold text-text-muted">
            {t("liveBlockedPeople")}
          </h3>
          <p className="text-label text-text-muted">
            {t(
              session?.role === "guest"
                ? "liveGuestBlockDescription"
                : "liveBlockDescription",
            )}
          </p>
          {loading && <p role="status">{t("liveBlockedLoading")}</p>}
          {loadError && (
            <div role="alert" className="text-label text-dialog-error">
              <p>{t("liveBlockedError")}</p>
              <button
                type="button"
                onClick={() => setRevision((value) => value + 1)}
              >
                {t("liveRoomsRetry")}
              </button>
            </div>
          )}
          {error && (
            <p role="alert" className="text-label text-dialog-error">
              {t(`errors.${error}`, {
                ns: "media",
                defaultValue: t("errors.unavailable", { ns: "media" }),
              })}
            </p>
          )}
          {!loading && !loadError && blocked.length === 0 && (
            <p className="text-label text-text-muted">
              {t("liveNoBlockedPeople")}
            </p>
          )}
          {!loadError && (
            <ul className="m-0 list-none p-0">
              {blocked.map((person) => (
                <li
                  key={person.id}
                  className="flex items-center justify-between gap-2 py-2 text-body"
                >
                  <span>{person.nickname}</span>
                  <span className="flex items-center gap-2">
                    <button
                      type="button"
                      className="rounded-option border-0 bg-surface-tab px-3 py-2 text-label text-text-tab hover:bg-surface-hover disabled:opacity-50"
                      disabled={disabled}
                      aria-label={t("liveReportPerson", {
                        name: person.nickname,
                      })}
                      onClick={() => onReport(person.id, person.nickname)}
                    >
                      {t("reportPerson")}
                    </button>
                    <button
                      type="button"
                      className="rounded-option border-0 bg-surface-tab px-3 py-2 text-label text-text-tab hover:bg-surface-hover disabled:opacity-50"
                      disabled={!canChange}
                      aria-label={t("liveUnblockPerson", {
                        name: person.nickname,
                      })}
                      onClick={() => void changeBlock(person.id, "unblock")}
                    >
                      {t("unblock")}
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
