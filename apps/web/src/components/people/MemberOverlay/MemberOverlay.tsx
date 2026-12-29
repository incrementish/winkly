import {
  Bell,
  ListMinus,
  MapPin,
  MoreHorizontal,
  Pencil,
  UserRound,
} from "lucide-react";
import {
  useCallback,
  useContext,
  useEffect,
  useEffectEvent,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useTranslation } from "react-i18next";
import {
  type MemberCommand,
  type MemberMessage,
  type MemberProfile,
  type MemberReply,
} from "../../../../../../shared/memberProtocol.mjs";
import { parseAvatar } from "../../../chat/avatar";
import { messageParts } from "../../../chat/gifs";
import { formatDateTime } from "../../../chat/clock";
import type { Reaction } from "../../../chat/reactions";
import { useTwelveHourClock } from "../../../clockPreference";
import type { TypingApi } from "../../../chat/useTyping";
import { type MemberRequest } from "../../../memberApi";
import type { MemberSimulation } from "../../../memberSimulation";
import { NAV_STOP_CLASS, navStop } from "../../../rowNavigation";
import { ActionMenu, ActionMenuItem } from "../../ui/ActionMenu/ActionMenu";
import {
  BlockPersonAction,
  FavoritePersonAction,
} from "../PersonActions/PersonActions";
import { usePersonReportActions } from "../../usePersonReportActions";
import { AvatarIcon } from "../Avatar/Avatar";
import { Button } from "../../ui/Button/Button";
import {
  CHAT_PERSON_BUTTON_CLASS,
  CHAT_PERSON_NAME_CLASS,
  BackToRoomContext,
  ChatBackButton,
} from "../../chat/ChatHeader/ChatHeader";
import { ErrorAlert } from "../../ui/ErrorAlert/ErrorAlert";
import { TextareaField } from "../../ui/Field/Field";
import { MutedText, SectionHeading } from "../../ui/Typography/Typography";
import { GifImage } from "../../media/GifImage/GifImage";
import {
  MemberComposer,
  MemberInlineComposer,
} from "../../chat/MemberComposer/MemberComposer";
import { MessageEntry } from "../../chat/MessageEntry/MessageEntry";
import { StatusRow } from "../../chat/MessageRow/MessageRow";
import { Modal } from "../../ui/Modal/Modal";
import { Notice } from "../../ui/Notice/Notice";
import { ProfileListField } from "../ProfileListField/ProfileListField";
import type { ReportCandidate } from "../../moderation/PersonReportDialog/PersonReportDialog";
import { AbsoluteTimestamp } from "../../ui/Timestamp/Timestamp";
import { PersonStatusTags } from "../../chat/DirectLists/DirectLists";
import { YouTubeEmbed } from "../../media/YouTubeEmbed/YouTubeEmbed";
import {
  useMemberFeatures,
  type MemberDraft as Draft,
  type MemberView as View,
} from "../MemberFeatures/memberFeaturesContext";
import { messagePresentation } from "../../messagePresentation";
import { MESSAGE_BUBBLE_TEXT_CLASS } from "../../../../components/chat/MessageBubble/MessageBubble";
import { ConversationNotice } from "../../../../components/chat/ConversationNotice/ConversationNotice";
import { ConversationIntro } from "../../../../components/chat/ConversationIntro/ConversationIntro";
import { ConversationHeader } from "../../../../components/chat/ConversationHeader/ConversationHeader";
import { MessageSearch } from "../../../../components/chat/MessageSearch/MessageSearch";
import { MessageSearchResults } from "../../../../components/chat/MessageList/MessageList";
import { MessageRow as PrototypeMessageRow } from "../../../../components/chat/MessageRow/MessageRow";
import { PresenceDot } from "../../../../components/people/Avatar/Avatar";
import { MutedTag } from "../../../../components/people/PersonTags/PersonTags";
import { ActionMenu as PrototypeActionMenu } from "../../../../components/ui/ActionMenu/ActionMenu";
import {
  ChatScrollContext,
  useChatScrollRegistration,
} from "../../ChatScrollContext";
import { ScrollArea } from "../../../../components/layout/ScrollArea/ScrollArea";
import { DIALOG_CONTROL_CLASS } from "../../../../components/layout/DialogFrame/DialogFrame";
import { ProfileAbout } from "../../../../components/people/ProfileDialog/ProfileDetails";
import { ProfileInterestList } from "../../../../components/people/ProfileDialog/ProfileInterestList";
import { ProfileDialog as PrototypeProfileDialog } from "../../../../components/people/ProfileDialog/ProfileDialog";
import { memberCategoryIcons } from "../../../../components/people/MemberFilters/MemberFilters";
import { getCountryCode, getCountryFlag } from "../../../profile/countries";
import { genderFor } from "../LiveOwnProfile/LiveOwnProfile";
const EMPTY_MESSAGES: MemberMessage[] = [];

// What a reaction of the member's own is told apart by.
const SELF_REACTOR = "self";

// Failures a retry cannot fix; the view polls on its own and recovers once the person is reachable again.
const PERMANENT_LOAD_ERRORS = [
  "member_contact_unavailable",
  "member_not_found",
  "invalid_token",
];

function commandFor(view: View, page = 1): MemberCommand {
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
      titleHidden={view.kind === "profile" && view.target !== "self"}
      size={
        view.kind === "profile" && view.target !== "self"
          ? "person-profile"
          : "wide"
      }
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
  embeddedFacts,
  onProfileSaved,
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
  embeddedFacts?: ReactNode;
  onProfileSaved?: () => void;
  typing?: TypingApi;
}) {
  const { t, i18n } = useTranslation();
  const twelveHour = useTwelveHourClock();
  const features = useMemberFeatures();
  const returnToRoom = useContext(BackToRoomContext);
  const timePrefix = useId();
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
  const [profileGallery, setProfileGallery] = useState<string[]>([]);
  const galleryTarget = view.kind === "profile" ? view.target : null;
  useEffect(() => {
    if (!galleryTarget) return;
    const controller = new AbortController();
    setProfileGallery([]);
    void request(
      { action: "gallery", target: galleryTarget },
      controller.signal,
    )
      .then((result) => {
        if (result.kind !== "gallery") throw new Error("unavailable");
        if (!controller.signal.aborted) setProfileGallery(result.images);
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted)
          setError(cause instanceof Error ? cause.message : "unavailable");
      });
    return () => controller.abort();
  }, [request, galleryTarget]);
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
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchPages, setSearchPages] = useState<
    { message: MemberMessage; page: number }[]
  >([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchRevision, setSearchRevision] = useState(0);
  const searchInput = useRef<HTMLInputElement>(null);
  const searchButton = useRef<HTMLButtonElement>(null);
  const searching = searchOpen && Boolean(searchQuery.trim());
  const searchTarget = view.kind === "conversation" ? view.target : null;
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
  useEffect(() => {
    if (!searching || !searchTarget) return;
    const controller = new AbortController();
    const load = async () => {
      setSearchLoading(true);
      setSearchError(null);
      try {
        const found: { message: MemberMessage; page: number }[] = [];
        let currentPage = 1;
        let nextPage: boolean;
        do {
          const value = await request(
            { action: "conversation", target: searchTarget, page: currentPage },
            controller.signal,
          );
          if (controller.signal.aborted) return;
          if (value.kind !== "conversation") throw new Error("unavailable");
          found.push(
            ...value.messages.map((message) => ({
              message,
              page: currentPage,
            })),
          );
          nextPage = value.nextPage;
          currentPage++;
        } while (nextPage);
        if (!controller.signal.aborted)
          setSearchPages([
            ...new Map(
              found.map((result) => [result.message.key, result]),
            ).values(),
          ]);
      } catch (failure) {
        if (!controller.signal.aborted) {
          setSearchPages([]);
          setSearchError(
            failure instanceof Error ? failure.message : "unavailable",
          );
        }
      } finally {
        if (!controller.signal.aborted) setSearchLoading(false);
      }
    };
    void load();
    return () => controller.abort();
  }, [request, searchTarget, searching, searchRevision, revision]);
  useEffect(() => {
    const now = Date.now() + offset.current;
    const retryAt =
      reply?.kind === "conversation" && reply.request?.retryAt
        ? Date.parse(reply.request.retryAt)
        : Infinity;
    const deadline = [...messages, ...searchPages.map(({ message }) => message)]
      .map((message) =>
        message.expiresAt ? Date.parse(message.expiresAt) : Infinity,
      )
      .concat(retryAt)
      .filter((value) => value > clock)
      .sort((a, b) => a - b)[0];
    if (deadline === undefined || !Number.isFinite(deadline)) return;
    const timeout = setTimeout(
      () => setClock(Date.now() + offset.current),
      Math.max(0, deadline - now),
    );
    return () => clearTimeout(timeout);
  }, [messages, searchPages, clock, reply]);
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
      if (searching) setSearchRevision((value) => value + 1);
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
    if (inline && conversation) {
      return (
        <button
          type="button"
          className="flex min-w-0 items-center gap-inline-loose rounded-filter border-0 bg-transparent p-0 text-left hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-focus-ring"
          onClick={() => showProfile(profile)}
        >
          <AvatarIcon
            avatar={parseAvatar(profile.avatar)}
            picture={profile.picture ?? undefined}
          />
          <span className="flex min-w-0 flex-col gap-inline-tight">
            <span className={`${CHAT_PERSON_NAME_CLASS} truncate`}>
              {profile.nickname}
            </span>
            <span className="flex items-center gap-1.5 text-caption text-text-status">
              <PersonStatusTags
                compact
                favorite={profile.favorite}
                blocked={profile.blocked}
              />
              {profile.contact === "accepted"
                ? t("members.contactAccepted")
                : profile.contact === "incoming"
                  ? t("members.personRequestedContact", {
                      name: profile.nickname,
                    })
                  : profile.pendingIntroduction !== null
                    ? t("members.youRequestedContact")
                    : null}
            </span>
          </span>
        </button>
      );
    }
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
    page: searching
      ? (searchPages.find((result) => result.message.key === message.key)
          ?.page ?? page)
      : page,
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
    async () => {
      await refresh();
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
  const profileActions = (
    profile: MemberProfile,
    message?: MemberMessage,
    trigger?: "avatar" | "intro" | "header" | "message" | "profile",
  ) => {
    const present = features?.simulation?.here.some(
      (person) => person.id === profile.id,
    );
    const muted = features?.mutedPeople.includes(profile.id) ?? false;
    const items = (
      <>
        {(message || (trigger && trigger !== "profile")) && (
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
        {features && !profile.blocked && !personReports.reported && (
          <ActionMenuItem onClick={() => features.setMuted(profile.id, !muted)}>
            <Bell
              size={18}
              aria-hidden="true"
              fill={muted ? "none" : "currentColor"}
            />
            {t(muted ? "dm.unmuteAction" : "dm.muteAction")}
          </ActionMenuItem>
        )}
        {!profile.favorite &&
          !profile.blocked &&
          !personReports.reported &&
          (view.kind === "conversation" ||
            (view.kind === "profile" && view.returnTo)) && (
            <ActionMenuItem
              onClick={() =>
                void act({ action: "hide-chat", target: profile.id }).then(
                  (success) => {
                    if (success) setView(null);
                  },
                )
              }
            >
              <ListMinus size={18} aria-hidden="true" />
              {t("dm.removeFromList")}
            </ActionMenuItem>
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
      </>
    );
    if (trigger && trigger !== "profile") {
      return (
        <PrototypeActionMenu
          name={profile.nickname}
          iconButton={trigger === "header"}
          alignEnd={trigger === "header"}
          content={
            trigger === "header" ? (
              <MoreHorizontal size={22} />
            ) : (
              <span
                className={
                  trigger === "intro"
                    ? "relative grid size-avatar-large place-items-center [&_[data-avatar]]:size-avatar-large [&_[data-picture]]:size-avatar-large"
                    : trigger === "message"
                      ? "relative grid size-9 place-items-center"
                      : "relative grid size-avatar place-items-center [&_[data-avatar]]:size-avatar [&_[data-picture]]:size-avatar"
                }
              >
                <AvatarIcon
                  avatar={parseAvatar(profile.avatar)}
                  picture={profile.picture ?? undefined}
                />
                {present && <PresenceDot presence="online" />}
              </span>
            )
          }
        >
          {items}
        </PrototypeActionMenu>
      );
    }
    return (
      <ActionMenu
        label={t("person.actions", { name: profile.nickname })}
        triggerClassName={
          trigger === "profile"
            ? `${DIALOG_CONTROL_CLASS} shrink-0 data-focus:outline-2 data-focus:outline-indigo-400 data-open:bg-dialog-control-hover [&_svg]:size-5`
            : undefined
        }
      >
        {items}
      </ActionMenu>
    );
  };
  const messageContent = (message: MemberMessage) => {
    const bubble = `${messagePresentation({ mine: message.own, moderator: false, direct: false }).bubble} ${message.own ? "" : "rounded-bl-sm"}`;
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
  const messageEntry = (
    profile: MemberProfile,
    message: MemberMessage,
    children: ReactNode,
    showBar = true,
  ) => {
    const timeId = `${timePrefix}-${message.key}`;
    const reactable = profile.contact === "accepted" && !restricted;
    const reacted: Reaction[] = message.reactions.map((emoji) => ({
      emoji,
      users: [
        message.own
          ? { guestId: profile.id, nickname: profile.nickname }
          : { guestId: SELF_REACTOR, nickname: t("members.you") },
      ],
    }));
    return (
      <MessageEntry
        id={message.key}
        mine={message.own}
        showBar={showBar}
        sentAt={message.sentAt}
        timeId={timeId}
        timestampTitle={
          message.expiresAt
            ? t("members.expires", {
                time: formatDateTime(
                  message.expiresAt,
                  i18n.resolvedLanguage,
                  twelveHour,
                ),
              })
            : undefined
        }
        reactions={
          reactable
            ? {
                ownIds: [SELF_REACTOR],
                onReact: (key, emoji) =>
                  void act({ action: "react", target: profile.id, key, emoji }),
              }
            : undefined
        }
        reacted={reacted}
        actions={message.own ? undefined : profileActions(profile, message)}
        onReport={
          message.own ? undefined : () => openMessageReport(profile, message)
        }
        reported={!!reportFor(message)}
      >
        {children}
      </MessageEntry>
    );
  };
  const messageBody = (
    profile: MemberProfile,
    message: MemberMessage,
    continuation: boolean,
    hasNext: boolean,
  ) => {
    const timeId = `${timePrefix}-${message.key}`;
    return (
      <li
        key={message.key}
        data-side={message.own ? "right" : "left"}
        className="@container flow-root min-w-0"
      >
        <PrototypeMessageRow
          own={message.own}
          continuation={continuation}
          hasNext={hasNext}
          avatar={
            message.own
              ? undefined
              : profileActions(profile, undefined, "message")
          }
        >
          {messageEntry(
            profile,
            message,
            <div className="relative max-w-full">
              <div
                {...navStop(message.key, true)}
                aria-describedby={timeId}
                className={`max-w-full rounded-2xl ${NAV_STOP_CLASS}`}
              >
                {messageContent(message)}
              </div>
            </div>,
          )}
        </PrototypeMessageRow>
      </li>
    );
  };
  const restrictionNotice = (
    profile: MemberProfile,
    compact = false,
    extraAction?: ReactNode,
  ) => {
    const message = t(
      personReports.reported
        ? "members.youReported"
        : profile.blocked
          ? "members.youBlocked"
          : denied
            ? "members.contactUnavailable"
            : "members.blockedBy",
      { name: profile.nickname },
    );
    const label = t(personReports.reported ? "report.view" : "members.unblock");
    const onAction = () => {
      if (personReports.reported) personReports.openDetails();
      else void act({ action: "unblock", target: profile.id });
    };
    const disabled = busy || !personReports.ready;
    return (
      <div
        className={
          inline && !compact
            ? "composer-surface relative z-20 px-0!"
            : undefined
        }
      >
        <ConversationNotice
          kind="restriction"
          compact={compact || !inline}
          extraAction={extraAction}
          message={message}
          description={t("members.messagesUnavailable")}
          action={
            profile.blocked || personReports.reported
              ? { label, onClick: onAction, disabled }
              : undefined
          }
        />
      </div>
    );
  };
  const ConversationComposer = inline ? MemberInlineComposer : MemberComposer;
  const backToRoom = returnToRoom && <ChatBackButton onClick={returnToRoom} />;
  const conversationLost =
    view.kind === "conversation" && reply?.kind !== "conversation";
  const pendingRequest =
    !restricted &&
    reply?.kind === "conversation" &&
    (reply.profile.contact === "incoming" ||
      reply.profile.pendingIntroduction !== null);
  const requestDetails =
    reply?.kind === "conversation" ? reply.request : undefined;
  const needsRequest =
    inline &&
    !restricted &&
    reply?.kind === "conversation" &&
    reply.profile.contact === "none" &&
    !requestDetails;
  const retryReady =
    !!requestDetails?.retryAt && Date.parse(requestDetails.retryAt) <= clock;
  const reopenableRequest =
    !restricted && reply?.kind === "conversation" && reply.profile.canReopen;
  const declinedRequest = reopenableRequest && !!requestDetails?.declinedAt;
  const showRequestIntro =
    needsRequest ||
    pendingRequest ||
    reopenableRequest ||
    requestDetails !== undefined;
  const requestMessage =
    pendingRequest || requestDetails
      ? messages.find(
          (message) =>
            (requestDetails
              ? message.key === requestDetails.messageKey
              : reply?.kind === "conversation" &&
                message.own === (reply.profile.contact !== "incoming")) &&
            (!message.expiresAt || Date.parse(message.expiresAt) > clock),
        )
      : undefined;
  const requestSentAt = requestDetails?.sentAt ?? requestMessage?.sentAt;
  const requestControls = (profile: MemberProfile) => (
    <>
      {reopenableRequest ? (
        <Button
          disabled={busy}
          onClick={() => void act({ action: "reopen", target: profile.id })}
        >
          {t("members.accept")}
        </Button>
      ) : (
        (["accept", "decline"] as const).map((action) => (
          <Button
            key={action}
            disabled={busy}
            onClick={() => void act({ action, target: profile.id })}
          >
            {t(`members.${action}`)}
          </Button>
        ))
      )}
      <Button
        disabled={busy || !personReports.ready}
        onClick={() => void act({ action: "block", target: profile.id })}
      >
        {t("members.block")}
      </Button>
      {requestMessage ? (
        reportButton(profile, requestMessage)
      ) : (
        <Button
          variant="inline"
          disabled={busy || !personReports.ready}
          onClick={() => personReports.openReport(profile)}
        >
          {t("person.report")}
        </Button>
      )}
    </>
  );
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
    <div className={inline ? "flex min-h-0 flex-1 flex-col" : "space-y-5"}>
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
                    <AbsoluteTimestamp sentAt={report.reportedAt} />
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
                onProfileSaved?.();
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
          {!embedded && reply.profile.owner && (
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
              {!embedded && !reply.profile.owner ? (
                (() => {
                  const person = reply.profile;
                  const gender = genderFor(parseAvatar(person.avatar));
                  const GenderIcon = memberCategoryIcons[gender];
                  const countryCode = getCountryCode(person.country ?? "");
                  const CountryFlag = countryCode
                    ? getCountryFlag(countryCode)
                    : undefined;
                  return (
                    <PrototypeProfileDialog
                      embedded
                      open
                      onClose={() => setView(null)}
                      displayName={person.nickname}
                      avatar={
                        <AvatarIcon
                          avatar={parseAvatar(person.avatar)}
                          picture={person.picture ?? undefined}
                          profileSize
                        />
                      }
                      status={t("identity.member")}
                      age={person.age ?? undefined}
                      gender={gender}
                      genderIcon={<GenderIcon size={16} aria-hidden="true" />}
                      countryFlag={
                        CountryFlag ? (
                          <CountryFlag aria-hidden="true" />
                        ) : undefined
                      }
                      extraFacts={
                        person.cityRegion ? (
                          <div>
                            <dt>{t("members.cityRegion")}</dt>
                            <dd>{person.cityRegion}</dd>
                          </div>
                        ) : undefined
                      }
                      gallery={profileGallery}
                      headerActions={profileActions(
                        person,
                        undefined,
                        "profile",
                      )}
                      headerBadges={
                        <>
                          {features?.mutedPeople.includes(person.id) && (
                            <MutedTag />
                          )}
                          <PersonStatusTags
                            compact
                            blocked={person.blocked || personReports.reported}
                            reported={personReports.reported}
                            onViewReport={personReports.openDetails}
                          />
                        </>
                      }
                      profile={{
                        about: person.bio,
                        country: person.country ?? "",
                        languages: person.languages,
                        openTo: person.openTo ?? [],
                        interestedIn: person.interestedIn ?? [],
                        sexualInterests: person.sexualInterests ?? [],
                        hobbies: person.interests,
                      }}
                    />
                  );
                })()
              ) : (
                <>
                  {embedded && (reply.profile.bio || reply.profile.owner) ? (
                    <ProfileAbout title={t("members.bio")}>
                      {reply.profile.bio || t("members.emptyBio")}
                    </ProfileAbout>
                  ) : (
                    (reply.profile.bio || reply.profile.owner) && (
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
                    )
                  )}
                  {embeddedFacts}
                  <div
                    className={
                      embedded
                        ? "grid gap-5 border-0 border-t border-solid border-border-divider pt-5 @[480px]:grid-cols-2"
                        : "grid gap-4 sm:grid-cols-2"
                    }
                  >
                    {(["interests", "languages"] as const).map(
                      (field) =>
                        (reply.profile[field].length > 0 ||
                          reply.profile.owner) &&
                        (embedded ? (
                          <ProfileInterestList
                            key={field}
                            title={t(`members.${field}`)}
                            items={reply.profile[field]}
                            empty={t("members.notAdded")}
                          />
                        ) : (
                          <section key={field} className="space-y-2">
                            <SectionHeading>
                              {t(`members.${field}`)}
                            </SectionHeading>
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
                        )),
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
                </>
              )}
              {!reply.profile.owner && (
                <div
                  className={
                    embedded
                      ? "space-y-5"
                      : "space-y-5 border-0 border-t border-solid border-border-divider pt-5"
                  }
                >
                  {(() => {
                    const person = reply.profile;
                    const returningToPerson =
                      returnTo !== undefined &&
                      ((view.kind === "profile" &&
                        returnTo.target === view.target) ||
                        returnTo.target === person.id);
                    const chatAction = (
                      <Button
                        onClick={() =>
                          setView({
                            kind: "conversation",
                            target: returningToPerson
                              ? returnTo.target
                              : person.id,
                            ...(returningToPerson &&
                              returnTo && { scrollTop: returnTo.scrollTop }),
                          })
                        }
                      >
                        {t(
                          returningToPerson
                            ? "members.backToPrivateChat"
                            : personReports.reported || person.blocked
                              ? "members.viewPrivateChat"
                              : "dm.openChat",
                        )}
                      </Button>
                    );
                    return personReports.reported || person.blocked ? (
                      restrictionNotice(person, true, chatAction)
                    ) : (
                      <div className="space-y-3">
                        {person.contact === "unavailable" &&
                          !person.canReopen &&
                          person.pendingIntroduction === null && (
                            <MutedText>
                              {t("members.contactUnavailable", {
                                name: person.nickname,
                              })}
                            </MutedText>
                          )}
                        {chatAction}
                      </div>
                    );
                  })()}
                </div>
              )}
            </>
          )}
        </>
      )}
      {reply?.kind === "conversation" && (
        <>
          {inline ? (
            <div className="chat-header-surface relative z-20 -mx-(--page-gutter) bg-surface-raised">
              <ConversationHeader
                title={reply.profile.nickname}
                personStatus={
                  features?.simulation?.here.some(
                    (profile) => profile.id === reply.profile.id,
                  )
                    ? t("activeNow")
                    : undefined
                }
                favorite={reply.profile.favorite}
                muted={
                  features?.mutedPeople.includes(reply.profile.id) ?? false
                }
                blocked={reply.profile.blocked}
                reported={personReports.reported}
                searching={searchOpen}
                backToRoom={Boolean(returnToRoom)}
                onBack={returnToRoom ?? undefined}
                avatar={profileActions(reply.profile, undefined, "avatar")}
                search={
                  <MessageSearch
                    open={searchOpen}
                    name={reply.profile.nickname}
                    value={searchQuery}
                    onChange={setSearchQuery}
                    onOpen={() => {
                      setSearchOpen(true);
                      requestAnimationFrame(() => searchInput.current?.focus());
                    }}
                    onClose={() => {
                      setSearchOpen(false);
                      setSearchQuery("");
                      requestAnimationFrame(() =>
                        searchButton.current?.focus(),
                      );
                    }}
                    onDismissEmpty={() => setSearchOpen(false)}
                    inputRef={searchInput}
                    buttonRef={searchButton}
                  />
                }
                actions={profileActions(reply.profile, undefined, "header")}
              />
            </div>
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
                  ? "flex min-h-40 flex-1 flex-col gap-3.5 py-message-list-inset chat-mobile:py-3.5 [&>*]:shrink-0"
                  : "flex max-h-[45dvh] flex-col gap-3.5 overflow-y-auto pb-3 pt-8"
              }
            >
              {inline && !searching && (page > 1 || reply.nextPage) && (
                <li className="flex flex-wrap justify-center gap-2">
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
                </li>
              )}
              {searching && (
                <li>
                  {searchLoading ? (
                    <p
                      role="status"
                      className="pt-3 text-center text-label text-text-muted"
                    >
                      {t("members.loading")}
                    </p>
                  ) : searchError ? (
                    <>
                      <ErrorAlert code={searchError} />
                      <Button
                        onClick={() => setSearchRevision((value) => value + 1)}
                      >
                        {t("members.retry")}
                      </Button>
                    </>
                  ) : (
                    <MessageSearchResults
                      count={
                        searchPages.filter(
                          ({ message }) =>
                            (!message.expiresAt ||
                              Date.parse(message.expiresAt) > clock) &&
                            message.text
                              .toLocaleLowerCase()
                              .includes(searchQuery.trim().toLocaleLowerCase()),
                        ).length
                      }
                    />
                  )}
                </li>
              )}
              {!searching && showRequestIntro && (
                <li>
                  <ConversationIntro
                    avatar={
                      inline ? (
                        profileActions(reply.profile, undefined, "intro")
                      ) : (
                        <AvatarIcon
                          avatar={parseAvatar(reply.profile.avatar)}
                          picture={reply.profile.picture ?? undefined}
                          large
                        />
                      )
                    }
                    name={reply.profile.nickname}
                    detail
                    description={
                      <>
                        {needsRequest
                          ? t("members.requestIntroduction")
                          : t(
                              (requestDetails?.own ??
                                (!reopenableRequest &&
                                  reply.profile.contact !== "incoming"))
                                ? "members.youRequestedContact"
                                : "members.personRequestedContact",
                              { name: reply.profile.nickname },
                            )}
                        {requestSentAt && (
                          <>
                            {" · "}
                            <AbsoluteTimestamp
                              sentAt={requestSentAt}
                              id={
                                requestMessage
                                  ? `${timePrefix}-${requestMessage.key}`
                                  : undefined
                              }
                            />
                          </>
                        )}
                      </>
                    }
                    requestMessage={
                      requestMessage
                        ? pendingRequest || declinedRequest
                          ? requestMessage.text
                          : messageEntry(
                              reply.profile,
                              requestMessage,
                              <span
                                {...navStop(requestMessage.key, true)}
                                aria-describedby={`${timePrefix}-${requestMessage.key}`}
                                className={`block rounded-card bg-surface-hover px-3.5 py-control-inset ${NAV_STOP_CLASS}`}
                              >
                                {requestMessage.text}
                              </span>,
                              false,
                            )
                        : (reply.profile.pendingIntroduction ?? undefined)
                    }
                  >
                    {inline &&
                      (reply.profile.contact === "incoming" ||
                        reopenableRequest) &&
                      requestControls(reply.profile)}
                  </ConversationIntro>
                </li>
              )}
              {[
                ...(searching
                  ? searchLoading || searchError
                    ? []
                    : searchPages.map(({ message }) => message)
                  : messages
                )
                  .filter(
                    (message) =>
                      (!message.expiresAt ||
                        Date.parse(message.expiresAt) > clock) &&
                      (searching
                        ? message.text
                            .toLocaleLowerCase()
                            .includes(searchQuery.trim().toLocaleLowerCase())
                        : (!showRequestIntro ||
                            message.key !== requestDetails?.messageKey) &&
                          !pendingRequest &&
                          reply.profile.pendingIntroduction === null),
                  )
                  .map((message) => ({
                    sentAt: message.sentAt,
                    message,
                  })),
                ...(!searching &&
                declinedRequest &&
                requestDetails?.declinedAt &&
                !(reply.events ?? []).some(
                  (event) =>
                    event.event === "declined" &&
                    event.sentAt === requestDetails.declinedAt,
                )
                  ? [
                      {
                        sentAt: requestDetails.declinedAt,
                        message: undefined,
                        node: (
                          <StatusRow
                            key="declined"
                            text={t("members.youDeclinedContact")}
                            sentAt={requestDetails.declinedAt}
                          />
                        ),
                      },
                    ]
                  : []),
                ...(!searching &&
                requestDetails &&
                (requestDetails.acceptedAt !== null ||
                  reply.profile.contact === "accepted")
                  ? [
                      {
                        sentAt:
                          requestDetails.acceptedAt ?? requestDetails.sentAt,
                        message: undefined,
                        node: (
                          <StatusRow
                            key="accepted"
                            text={t(
                              requestDetails.own
                                ? "members.personAcceptedContact"
                                : "members.youAcceptedContact",
                              { name: reply.profile.nickname },
                            )}
                            sentAt={requestDetails.acceptedAt ?? undefined}
                          />
                        ),
                      },
                    ]
                  : []),
                ...(searching ? [] : (reply.events ?? [])).map((event) => ({
                  sentAt: event.sentAt,
                  message: undefined,
                  node: (
                    <StatusRow
                      key={event.key}
                      text={t(
                        event.event === "declined"
                          ? "members.youDeclinedContact"
                          : event.own
                            ? `members.chatEvents.${event.event}`
                            : event.event === "blocked"
                              ? "members.blockedBy"
                              : "members.unblockedBy",
                        { name: reply.profile.nickname },
                      )}
                      sentAt={event.sentAt}
                    />
                  ),
                })),
              ]
                .sort((a, b) => Date.parse(a.sentAt) - Date.parse(b.sentAt))
                .map((item, index, entries) =>
                  item.message
                    ? messageBody(
                        reply.profile,
                        item.message,
                        entries[index - 1]?.message?.own === item.message.own,
                        entries[index + 1]?.message?.own === item.message.own,
                      )
                    : item.node,
                )}
            </ul>
          </ScrollArea>
          {(reply.profile.contact === "incoming" || reopenableRequest) &&
            !restricted &&
            !inline && (
              <div className="flex gap-2">{requestControls(reply.profile)}</div>
            )}
          {(inline && pendingRequest) ||
          reopenableRequest ? null : restricted ? (
            restrictionNotice(reply.profile)
          ) : reply.profile.contact === "none" ||
            reply.profile.contact === "accepted" ||
            retryReady ||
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
                  {requestDetails?.retryAt
                    ? t("members.requestRetryAt", {
                        time: formatDateTime(
                          requestDetails.retryAt,
                          i18n.resolvedLanguage,
                          twelveHour,
                        ),
                      })
                    : t("members.contactUnavailable", {
                        name: reply.profile.nickname,
                      })}
                </Notice>
              </div>
            )
          )}
        </>
      )}
      {!searching &&
        reply &&
        "nextPage" in reply &&
        !(inline && reply.kind === "conversation") && (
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
