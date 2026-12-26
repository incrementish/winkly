import { MapPin, Pencil, UserRound } from "lucide-react";
import {
  useCallback,
  useContext,
  useEffect,
  useEffectEvent,
  useId,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import {
  type MemberCommand,
  type MemberMessage,
  type MemberProfile,
  type MemberReply,
} from "../../../../shared/memberProtocol.mjs";
import { parseAvatar } from "../chat/avatar";
import { messageParts } from "../chat/gifs";
import type { Reaction } from "../chat/reactions";
import type { TypingApi } from "../chat/useTyping";
import { type MemberRequest } from "../memberApi";
import type { MemberSimulation } from "../memberSimulation";
import { NAV_STOP_CLASS, navStop } from "../rowNavigation";
import { ActionMenu, ActionMenuItem } from "./ActionMenu";
import { BlockPersonAction, FavoritePersonAction } from "./PersonActions";
import { usePersonReportActions } from "./usePersonReportActions";
import { AvatarIcon } from "./Avatar";
import { Button } from "./Button";
import {
  CHAT_PERSON_BUTTON_CLASS,
  CHAT_PERSON_NAME_CLASS,
  ChatBackButton,
  ChatHeader,
} from "./ChatHeader";
import { ErrorAlert } from "./ErrorAlert";
import { TextareaField } from "./Field";
import { MutedText, SectionHeading } from "./Typography";
import { GifImage } from "./GifImage";
import { MemberComposer, MemberInlineComposer } from "./MemberComposer";
import { MessageEntry } from "./MessageEntry";
import { StatusRow } from "./MessageRow";
import { Modal } from "./Modal";
import { Notice } from "./Notice";
import { ProfileListField } from "./ProfileListField";
import type { ReportCandidate } from "./PersonReportDialog";
import { PrivateMessageTimestamp, Timestamp } from "./Timestamp";
import { PersonStatusTags } from "./DirectLists";
import { YouTubeEmbed } from "./YouTubeEmbed";
import {
  useMemberFeatures,
  type MemberDraft as Draft,
  type MemberView as View,
} from "./memberFeaturesContext";
import { messagePresentation } from "./messagePresentation";
import { MESSAGE_BUBBLE_TEXT_CLASS } from "../../prototype/src/components/chat/MessageBubble/MessageBubble";
import { ConversationNotice } from "../../prototype/src/components/chat/ConversationNotice/ConversationNotice";
import {
  ChatScrollContext,
  useChatScrollRegistration,
} from "./ChatScrollContext";
import { ScrollArea } from "../../prototype/src/components/layout/ScrollArea/ScrollArea";
const EMPTY_MESSAGES: MemberMessage[] = [];
const EMPTY_REQUESTS: Extract<MemberReply, { kind: "inbox" }>["requests"] = [];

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

export function MemberOverlay({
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
      autoFocus={false}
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

export function MemberOverlayContent({
  request,
  initialReply,
  revision,
  simulated,
  view,
  setView,
  drafts,
  embedded = false,
  inline = false,
  editableOwner = true,
  editorOnly = false,
  typing,
}: {
  request: MemberRequest;
  initialReply?: MemberReply | Error;
  revision: number;
  simulated: boolean;
  view: View;
  setView: (view: View | null) => void;
  drafts: Map<string, Draft>;
  embedded?: boolean;
  inline?: boolean;
  editableOwner?: boolean;
  editorOnly?: boolean;
  typing?: TypingApi;
}) {
  const { t } = useTranslation();
  const features = useMemberFeatures();
  const viewport = useContext(ChatScrollContext);
  const registerViewport = useChatScrollRegistration();
  const returnTo = view.kind === "profile" ? view.returnTo : undefined;
  const initialValue = initialReply instanceof Error ? null : initialReply;
  const firstReply = useRef(initialReply);
  const [reply, setReply] = useState<MemberReply | null>(initialValue ?? null);
  // Who the conversation is with, kept when an error clears the reply.
  const [contact, setContact] = useState<MemberProfile | null>(
    initialValue?.kind === "conversation" ? initialValue.profile : null,
  );
  const [error, setError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(
    initialReply instanceof Error ? initialReply.message : null,
  );
  const missingConversation =
    inline && view.kind === "conversation" && loadError === "member_not_found";
  const closeMissingConversation = useEffectEvent(() => setView(null));
  useEffect(() => {
    if (missingConversation) closeMissingConversation();
  }, [missingConversation]);
  // The person has stopped the conversation, which is still shown as last seen.
  const denied =
    view.kind === "conversation" &&
    reply?.kind === "conversation" &&
    loadError === "member_contact_unavailable";
  const restricted =
    reply?.kind === "conversation" &&
    (reply.profile.blocked || reply.blockedBy || denied);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editorVersion, setEditorVersion] = useState(0);
  const [saved, setSaved] = useState(false);
  const [page, setPage] = useState(1);
  const [clock, setClock] = useState(initialValue?.now ?? Date.now());
  const historyList = useRef<HTMLUListElement | null>(null);
  const restoreHistory = useCallback(
    (element: HTMLUListElement | null) => {
      historyList.current = element;
      if (
        element &&
        view.kind === "conversation" &&
        view.scrollTop !== undefined &&
        !inline
      )
        element.scrollTop = view.scrollTop;
    },
    [view, inline],
  );
  useEffect(() => {
    if (
      !inline ||
      !viewport ||
      !historyList.current ||
      !viewport.contains(historyList.current) ||
      view.kind !== "conversation" ||
      view.scrollTop === undefined
    )
      return;
    const top = view.scrollTop;
    const frame = requestAnimationFrame(() => {
      viewport.scrollTop = top;
    });
    return () => cancelAnimationFrame(frame);
  }, [inline, viewport, view]);
  const offset = useRef(initialValue ? initialValue.now - Date.now() : 0);
  const active = useRef(true);
  const generation = useRef(0);
  const readKeys = useRef(new Set<string>());
  const refresh = useCallback(
    async (signal?: AbortSignal) => {
      const requestGeneration = ++generation.current;
      try {
        const initial = firstReply.current;
        firstReply.current = undefined;
        if (initial instanceof Error) throw initial;
        const value =
          initial ?? (await request(commandFor(view, page), signal));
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
          const keys = value.messages
            .filter(
              (message) => !message.own && !readKeys.current.has(message.key),
            )
            .map((message) => message.key);
          if (
            keys.length &&
            (value.profile.contact === "accepted" ||
              value.profile.contact === "incoming")
          ) {
            keys.forEach((key) => readKeys.current.add(key));
            try {
              await request(
                { action: "read", target: view.target, keys },
                signal,
              );
            } catch (failure) {
              keys.forEach((key) => readKeys.current.delete(key));
              throw failure;
            }
          }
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
  const requests = reply?.kind === "inbox" ? reply.requests : EMPTY_REQUESTS;
  useEffect(() => {
    const now = Date.now() + offset.current;
    const deadline = [
      ...messages,
      ...requests.map((request) => request.message),
    ]
      .map((message) =>
        message.expiresAt ? Date.parse(message.expiresAt) : Infinity,
      )
      .filter((value) => value > clock)
      .sort((a, b) => a - b)[0];
    if (deadline === undefined || !Number.isFinite(deadline)) return;
    const timeout = setTimeout(
      () => setClock(Date.now() + offset.current),
      Math.max(0, deadline - now),
    );
    return () => clearTimeout(timeout);
  }, [messages, requests, clock]);
  const liveRequests = requests.filter(
    ({ message }) =>
      !message.expiresAt || Date.parse(message.expiresAt) > clock,
  );
  const act = async (command: MemberCommand) => {
    if (busy) return false;
    setBusy(true);
    setError(null);
    try {
      await request(command);
      if (command.action === "favorite" || command.action === "unfavorite")
        features?.refreshFavorites();
      if (!active.current) return true;
      await refresh();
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
              scrollTop:
                (inline ? viewport : historyList.current)?.scrollTop ?? 0,
            },
          }
        : {}),
    });
  const person = (profile: MemberProfile, conversation = false) => {
    const content = (
      <>
        <AvatarIcon
          avatar={parseAvatar(profile.avatar)}
          picture={profile.picture ?? undefined}
          small={!conversation}
          large={conversation && !inline}
        />
        <span className="min-w-0 truncate">{profile.nickname}</span>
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
      <button
        type="button"
        className={`button-outline flex min-w-0 items-center rounded py-1 text-left hover:bg-white/10 ${conversation ? "gap-5 px-5 text-3xl font-semibold leading-tight sm:text-4xl" : "h-9 gap-2 px-2"}`}
        onClick={() => showProfile(profile)}
      >
        {content}
      </button>
    );
  };
  const reportButton = (profile: MemberProfile, message: MemberMessage) => (
    <Button
      variant="inline"
      onClick={() =>
        personReports.openReport(profile, reportCandidate(message))
      }
    >
      {t("person.report")}
    </Button>
  );
  const messageReports =
    reply?.kind === "conversation" || reply?.kind === "profile"
      ? (reply.reports ?? [])
      : [];
  const reportProfile =
    reply?.kind === "profile" || reply?.kind === "conversation"
      ? reply.profile
      : null;
  const reportCandidate = (message: MemberMessage): ReportCandidate => ({
    kind: "private",
    key: message.key,
    page,
    text: message.text,
    sentAt: message.sentAt,
  });
  const personReports = usePersonReportActions(
    request,
    reply?.kind === "profile" || reply?.kind === "conversation"
      ? reply.profile.owner
        ? null
        : reply.profile
      : null,
    revision,
    simulated,
    async (profile, messageReport) => {
      await refresh();
      if (profile && messageReport && view.kind === "inbox")
        setView({ kind: "inbox", reported: profile.nickname });
    },
    {
      enabled: view.kind === "blocked",
      candidates:
        reply?.kind === "conversation"
          ? reply.messages
              .filter((message) => !message.own)
              .map(reportCandidate)
          : [],
      legacyReports: reportProfile
        ? messageReports.map((report) => ({
            ...report,
            target: reportProfile.id,
            nickname: reportProfile.nickname,
            legacy: true,
            messages: [
              {
                kind: "private",
                key: report.key,
                text: report.text,
                sentAt: report.sentAt,
              },
            ],
          }))
        : [],
    },
  );
  const reportFor = (message: MemberMessage) =>
    personReports.messageReported(message.key);
  const openMessageReport = (
    profile: MemberProfile,
    message: MemberMessage,
  ) => {
    personReports.openReport(profile, reportCandidate(message));
  };
  const profileActions = (profile: MemberProfile, message?: MemberMessage) => (
    <ActionMenu label={t("person.actions", { name: profile.nickname })}>
      {message && (
        <ActionMenuItem onClick={() => showProfile(profile)}>
          <UserRound aria-hidden="true" className="size-4" />
          {t("person.viewProfile")}
        </ActionMenuItem>
      )}
      {profile.favoritable && (
        <FavoritePersonAction
          favorite={profile.favorite}
          unavailable={profile.blocked || profile.contact === "unavailable"}
          disabled={busy}
          onClick={() =>
            void act({
              action: profile.favorite ? "unfavorite" : "favorite",
              target: profile.id,
            })
          }
        />
      )}
      {personReports.ready && !personReports.reported && (
        <BlockPersonAction
          blocked={profile.blocked}
          disabled={busy}
          onClick={() =>
            void act({
              action: profile.blocked ? "unblock" : "block",
              target: profile.id,
            })
          }
        />
      )}
      {personReports.itemFor(
        profile,
        message ? reportCandidate(message) : undefined,
      )}
    </ActionMenu>
  );
  const messageContent = (message: MemberMessage) => {
    const bubble = `${messagePresentation({ mine: message.own, moderator: false, direct: false }).bubble} ${message.own ? "rounded-br-sm" : "rounded-bl-sm"}`;
    const parts = messageParts(message.text);
    if (!parts.some((part) => part.gif || part.youtube))
      return (
        <p className={`${MESSAGE_BUBBLE_TEXT_CLASS} ${bubble}`}>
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
    const reactable = profile.contact === "accepted" && !restricted;
    // Only the recipient reacts, so what a message has is its recipient's.
    const reacted: Reaction[] = message.reactions.map((emoji) => ({
      emoji,
      users: [
        message.own
          ? { guestId: profile.id, nickname: profile.nickname }
          : { guestId: SELF_REACTOR, nickname: t("members.you") },
      ],
    }));
    return (
      <li
        key={message.key}
        data-side={message.own ? "right" : "left"}
        className={`flex min-w-0 items-end gap-2 ${message.own ? "flex-row-reverse" : ""}`}
      >
        <div
          className={`flex min-w-0 max-w-[80%] flex-col gap-1 ${message.own ? "items-end" : "items-start"}`}
        >
          {!message.own &&
            (profile.favorite ||
              profile.blocked ||
              reportFor(message) ||
              personReports.reported) && (
              <div className="flex max-w-full flex-wrap items-center gap-x-2 text-xs">
                <PersonStatusTags
                  favorite={profile.favorite}
                  blocked={profile.blocked}
                  reported={!!reportFor(message) || personReports.reported}
                  onViewReport={
                    reportFor(message)
                      ? () => openMessageReport(profile, message)
                      : personReports.reported
                        ? personReports.openDetails
                        : undefined
                  }
                  reportTitle={
                    reportFor(message) ? t("report.reported") : undefined
                  }
                />
              </div>
            )}
          <MessageEntry
            id={message.key}
            mine={message.own}
            barOverTimestamp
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
            actions={message.own ? undefined : profileActions(profile, message)}
            onReport={
              message.own
                ? undefined
                : () => openMessageReport(profile, message)
            }
            reported={!!reportFor(message)}
          >
            <div className="relative max-w-full pt-4">
              <div
                {...navStop(message.key, true)}
                className={`max-w-full rounded-2xl ${NAV_STOP_CLASS}`}
              >
                {messageContent(message)}
              </div>
              <PrivateMessageTimestamp
                sentAt={message.sentAt}
                mine={message.own}
                title={
                  message.expiresAt
                    ? t("members.expires", {
                        time: new Date(message.expiresAt).toLocaleString([], {
                          dateStyle: "short",
                          timeStyle: "short",
                        }),
                      })
                    : undefined
                }
              />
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
    <span
      className={`flex min-w-0 items-center gap-5 ${inline ? CHAT_PERSON_NAME_CLASS : "text-3xl font-semibold leading-tight sm:text-4xl"}`}
    >
      <AvatarIcon
        avatar={parseAvatar(contact.avatar)}
        picture={contact.picture ?? undefined}
        large={!inline}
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
      {personReports.dialogs}
      {(error || (loadError && !denied && !missingConversation)) && (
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
            <MutedText>{t("members.noBlockedPeople")}</MutedText>
          )}
          {reply.people.map(({ profile, report }) => (
            <section
              key={profile.id}
              className="space-y-2 border-b border-neutral-700 pb-4 last:border-0"
            >
              <div className="flex items-center justify-between gap-3">
                {person(profile)}
                <Button
                  disabled={busy || !personReports.ready}
                  onClick={() =>
                    personReports.reportedFor(profile.id)
                      ? personReports.openReport(profile)
                      : void act({ action: "unblock", target: profile.id })
                  }
                >
                  {t(
                    personReports.reportedFor(profile.id)
                      ? "report.view"
                      : "members.unblock",
                  )}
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
          <SectionHeading>{t("members.bio")}</SectionHeading>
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
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-2xl font-semibold wrap-anywhere">
                    {reply.profile.nickname}
                  </h2>
                  {!reply.profile.owner && (
                    <PersonStatusTags
                      blocked={reply.profile.blocked || personReports.reported}
                      reported={personReports.reported}
                      onViewReport={personReports.openDetails}
                    />
                  )}
                </div>
                <MutedText className="mt-1">{t("identity.member")}</MutedText>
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
                    <SectionHeading>{t("members.bio")}</SectionHeading>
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
                        <SectionHeading>{t(`members.${field}`)}</SectionHeading>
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
                            <MutedText>{t("members.notAdded")}</MutedText>
                          )}
                        </div>
                      </section>
                    ),
                )}
              </div>
              {reply.profile.cityRegion && (
                <MutedText className="flex items-center gap-2">
                  <MapPin className="size-4 shrink-0" aria-hidden="true" />
                  <span className="wrap-anywhere">
                    {reply.profile.cityRegion}
                  </span>
                </MutedText>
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
              {!reply.profile.owner && (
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
                      : reply.profile.contact === "unavailable" &&
                          reply.profile.pendingIntroduction === null
                        ? "dm.openChat"
                        : "members.message",
                  )}
                </Button>
              )}
              {!reply.profile.owner &&
                (personReports.reported ||
                  reply.profile.blocked ||
                  (reply.profile.contact === "unavailable" &&
                    reply.profile.pendingIntroduction === null)) && (
                  <MutedText>
                    {t(
                      personReports.reported
                        ? "members.reportedContactUnavailable"
                        : reply.profile.blocked
                          ? "members.youBlocked"
                          : "members.contactUnavailable",
                      { name: reply.profile.nickname },
                    )}
                  </MutedText>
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
          {!liveRequests.length && (
            <MutedText>{t("members.noRequests")}</MutedText>
          )}
          {liveRequests.map(({ profile, message }) => (
            <section
              key={profile.id}
              className="space-y-2 rounded border border-neutral-700 p-3"
            >
              <div className="flex items-center justify-between gap-3">
                {person(profile)}
                <Timestamp
                  sentAt={message.sentAt}
                  className="shrink-0 text-xs text-neutral-500"
                  title={new Date(message.sentAt).toLocaleString()}
                />
              </div>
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
          {!reply.conversations.some((profile) => profile.unread > 0) && (
            <MutedText>{t("members.noConversations")}</MutedText>
          )}
          {reply.conversations
            .filter((profile) => profile.unread > 0)
            .map((profile) => (
              <div key={profile.id}>
                <Button
                  variant="ghost"
                  onClick={() =>
                    setView({ kind: "conversation", target: profile.id })
                  }
                >
                  {profile.nickname}
                  <span className="rounded-full bg-indigo-500 px-2 text-xs text-white">
                    <span aria-hidden="true">{profile.unread}</span>
                    <span className="sr-only">
                      {t("dm.unread", { count: profile.unread })}
                    </span>
                  </span>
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
              person={person(reply.profile, true)}
              actions={profileActions(reply.profile)}
            />
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2">
                  {person(reply.profile, true)}
                </div>
                {profileActions(reply.profile)}
              </div>
            </div>
          )}
          <ScrollArea
            enabled={inline}
            onViewportChange={registerViewport}
            className={
              inline
                ? "-mx-(--page-gutter) min-h-0 flex-1 overflow-y-auto px-(--page-gutter) [&_.scroll-content]:flex [&_.scroll-content]:min-h-full [&_.scroll-content]:flex-col"
                : "contents [&_.scroll-content]:contents"
            }
          >
            <ul
              ref={restoreHistory}
              role="log"
              aria-label={t("dm.title", { name: reply.profile.nickname })}
              className={
                inline
                  ? "flex min-h-40 flex-1 flex-col gap-3.5 pb-3 pt-8 [&>*]:shrink-0"
                  : "flex max-h-[45dvh] flex-col gap-3.5 overflow-y-auto pb-3 pt-8"
              }
            >
              {reply.profile.contact === "accepted" && (
                <StatusRow text={t("members.expiryExplanation")} />
              )}
              {[
                ...messages
                  .filter(
                    (message) =>
                      (!message.expiresAt ||
                        Date.parse(message.expiresAt) > clock) &&
                      reply.profile.pendingIntroduction === null,
                  )
                  .map((message) => ({
                    sentAt: message.sentAt,
                    node: messageBody(reply.profile, message),
                  })),
                ...(reply.events ?? []).map((event) => ({
                  sentAt: event.sentAt,
                  node: (
                    <StatusRow
                      key={event.key}
                      sentAt={event.sentAt}
                      text={t(
                        event.own
                          ? `members.chatEvents.${event.event}`
                          : event.event === "blocked"
                            ? "members.blockedBy"
                            : "members.unblockedBy",
                        { name: reply.profile.nickname },
                      )}
                    />
                  ),
                })),
              ]
                .sort((a, b) => Date.parse(a.sentAt) - Date.parse(b.sentAt))
                .map(({ node }) => node)}
            </ul>
          </ScrollArea>
          {reply.profile.contact === "incoming" &&
            !restricted &&
            (inline ? (
              <div className="composer-surface sticky bottom-0 z-20">
                <ConversationNotice
                  kind="incoming"
                  name={reply.profile.nickname}
                  busy={busy}
                  incomingLabels={{
                    prompt: t("members.acceptRequestPrompt"),
                    accept: t("members.accept"),
                    decline: t("members.decline"),
                  }}
                  onRespond={(accept) =>
                    void act({
                      action: accept ? "accept" : "decline",
                      target: reply.profile.id,
                    })
                  }
                />
              </div>
            ) : (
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
            ))}
          {restricted ? (
            <div
              role="alert"
              className={
                inline
                  ? "composer-surface sticky bottom-0 z-20 flex flex-wrap items-center gap-2 bg-surface-raised py-4"
                  : "flex flex-wrap items-center gap-2"
              }
            >
              <span className="text-sm text-neutral-400">
                {t(
                  reply.profile.blocked
                    ? personReports.reported
                      ? "members.youReported"
                      : "members.youBlocked"
                    : "members.blockedBy",
                  { name: reply.profile.nickname },
                )}
              </span>
              {reply.profile.blocked && (
                <Button
                  disabled={busy || !personReports.ready}
                  onClick={() => {
                    if (personReports.reported) personReports.openDetails();
                    else
                      void act({
                        action: "unblock",
                        target: reply.profile.id,
                      });
                  }}
                >
                  {t(
                    personReports.reported ? "report.view" : "members.unblock",
                  )}
                </Button>
              )}
            </div>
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
              typing={typing}
            />
          ) : (
            reply.profile.contact !== "incoming" && (
              <div
                className={
                  inline
                    ? "composer-surface sticky bottom-0 z-20 flex items-center bg-surface-raised py-4"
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
    </div>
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
  const bioId = useId();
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
      <TextareaField
        id={bioId}
        label={t("members.bio")}
        labelClassName="block text-sm"
        disabled={busy}
        maxLength={500}
        value={bio}
        onChange={(event) => {
          setBio(event.target.value);
          onChange?.();
        }}
      />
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
