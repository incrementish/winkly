import {
  startTransition,
  useCallback,
  useContext,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type SubmitEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal, flushSync } from "react-dom";
import {
  Megaphone,
  LogOut,
  PanelRightClose,
  UsersRound,
  X,
} from "lucide-react";
import { AnimatePresence, motion, useIsPresent } from "motion/react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router";

import type {
  ActionResult,
  Announcement,
  AnnounceResult,
  ChatMessage,
  DirectApi,
  Member,
  Session,
} from "../../../chat/useChat";
import { PLAIN_AVATAR } from "../../../chat/avatar";
import { isStatus, type Partner } from "../../../chat/direct";
import { runs } from "../../../chat/runs";
import type { ReportReason } from "../../../chat/types";
import { useComposer } from "../../../chat/useComposer";
import type { TypingApi } from "../../../chat/useTyping";
import { TypingIndicator } from "../TypingIndicator/TypingIndicator";
import { useRetryCountdown } from "../../../chat/useRetryCountdown";
import {
  timeline,
  withDirect,
  type RoomEvent,
  type TimelineItem,
} from "../../../chat/roomEvents";
import { focusMessageBox } from "../../../focusMessageBox";
import {
  conversationFocusTarget,
  firstFocusable,
  focusAfterNavigation,
  roomsFocusTarget,
} from "../../../focusNavigation";
import { transitionChat, withoutChatTransition } from "../../../chatTransition";
import { memberAction, type MemberRequest } from "../../../memberApi";
import {
  MESSAGE_READING_EVENT,
  REACTION_FOLLOW_EVENT,
  revealMessage,
} from "../../../messageNavigation";
import { dropHeldScroll } from "../../../scrollHold";
import { useReloadUiContext } from "../../../reloadUi";
import { LOBBY_PATH, overviewRoomSlug, roomPath } from "../../../place";
import {
  NAV_STOP_CLASS,
  navStop,
  useRowNavigation,
} from "../../../rowNavigation";
import { DirectChat } from "../DirectChat/DirectChat";
import { BackToRoomContext } from "../ChatHeader/ChatHeader";
import { ComposerBar } from "../ComposerBar/ComposerBar";
import { Timestamp } from "../../ui/Timestamp/Timestamp";
import { hasModeratorStyle } from "../../messagePresentation";
import { ErrorAlert } from "../../ui/ErrorAlert/ErrorAlert";
import {
  MessageGroup,
  QuotedMessage,
  StatusRow,
} from "../MessageRow/MessageRow";
import { HistoryControls } from "../../../../components/chat/HistoryControls/HistoryControls";
import { MessageLog } from "../MessageLog/MessageLog";
import {
  ChatScrollContext,
  ChatScrollRegistrationContext,
} from "../../ChatScrollContext";
import { Notice } from "../../ui/Notice/Notice";
import {
  MentionsProvider,
  type MentionsValue,
} from "../../people/Mentions/Mentions";
import {
  PersonReportDialog,
  normalizePersonReports,
} from "../../moderation/PersonReportDialog/PersonReportDialog";
import type { MessageReport } from "../../../../../../shared/reportDetails.mjs";
import { RoomPanel, type SidebarRoom } from "../../rooms/RoomPanel/RoomPanel";
import { SidebarToggle } from "../../rooms/SidebarToggle/SidebarToggle";
import { sidebarPeople } from "../../sidebarPeople";
import { hasStaffReportTarget, useSidebarPeople } from "../../useSidebarPeople";
import { ActionMenu, ActionMenuItem } from "../../ui/ActionMenu/ActionMenu";
import {
  IdentityActionsProvider,
  useIdentityNames,
} from "../../people/Identity/Identity";
import { useMemberFeatures } from "../../people/MemberFeatures/MemberFeatures";
import { RoomSearch } from "../../rooms/RoomSearch/RoomSearch";
import { Avatar } from "../../../../components/people/Avatar/Avatar";
import { ConversationHeader } from "../../../../components/chat/ConversationHeader/ConversationHeader";
import { ConversationIntro } from "../../../../components/chat/ConversationIntro/ConversationIntro";
import { ScrollArea } from "../../../../components/layout/ScrollArea/ScrollArea";
import { HeaderControl } from "../../../../components/layout/HeaderControl/HeaderControl";
import { IconButton } from "../../../../components/ui/IconButton/IconButton";
import { RoomActionMenu } from "../../../../components/chat/ChatActionMenu/ChatActionMenu";
import { MoreHorizontal } from "lucide-react";
import type { SitePage } from "../../../../components/layout/SiteFooter/SiteFooter";
import { ViewTransition } from "../../layout/ViewTransition/ViewTransition";
import {
  setViewTransitionTiming,
  VIEW_TRANSITION,
  VIEW_TRANSITION_INCOMING_DELAY,
} from "../../layout/ViewTransition/viewTransitionTiming";

type MessageItem = Extract<TimelineItem, { kind: "message" }>;
type DirectItem = Extract<TimelineItem, { kind: "direct" }>;

let activeRoomEntry: ViewTransition | undefined;
let releaseRoomEntry: (() => void) | undefined;

function MainView({
  children,
  mobilePanelOpen,
  animateOnMount,
}: {
  children: ReactNode;
  mobilePanelOpen: boolean;
  animateOnMount: boolean;
}) {
  const present = useIsPresent();
  const [entering, setEntering] = useState(animateOnMount);

  return (
    <motion.div
      data-main-view=""
      inert={!present}
      aria-hidden={present ? undefined : true}
      data-page-transitioning={entering || !present ? "" : undefined}
      custom={{ animate: animateOnMount }}
      variants={{
        enter: { opacity: 0 },
        center: {
          opacity: 1,
          transition: {
            ...VIEW_TRANSITION,
            delay: animateOnMount ? VIEW_TRANSITION_INCOMING_DELAY : 0,
          },
        },
        exit: ({ animate }: { direction: number; animate: boolean }) =>
          animate
            ? { opacity: 0 }
            : { opacity: 0, transition: { duration: 0 } },
      }}
      initial={animateOnMount ? "enter" : false}
      animate="center"
      exit="exit"
      transition={VIEW_TRANSITION}
      onAnimationComplete={() => setEntering(false)}
      className={`show-chat sticky top-(--header-height) -mt-4 col-start-1 row-start-1 flex h-[calc(100dvh-var(--header-height))] min-w-0 overflow-hidden min-[701px]:col-start-2 ${mobilePanelOpen ? "chat-mobile:hidden" : ""}`}
    >
      {children}
    </motion.div>
  );
}

// Who an item in the log is by, so that what somebody wrote in a row is shown together. A private message is by its
// sender to one person, and a message whose author was banned stands alone.
function runAuthor(item: TimelineItem): string | undefined {
  if (item.kind === "message" && !item.message.banned) {
    return `room:${item.message.guestId}:${hasModeratorStyle(item.message)}`;
  }

  if (item.kind === "direct") {
    return `direct:${item.message.fromGuestId}:${item.partner.guestId}`;
  }

  return undefined;
}
interface ChatRoomProps {
  roomSlug: string;
  roomName: string;
  introName?: string;
  roomTheme?: string;
  roomCategoryName: string;
  roomHistory?: SidebarRoom[];
  currentRoomActions?: Pick<
    SidebarRoom,
    "favorite" | "muted" | "onFavorite" | "onToggleNotifications"
  >;
  roomHistoryError?: string | null;
  onRoomInteraction?: () => void;
  sidebarOpen?: boolean;
  membersOpen: boolean;
  onMembersOpenChange: (open: boolean) => void;
  onMembersVisibleChange: (visible: boolean) => void;
  focusSidebar?: boolean;
  unreadCount?: number;
  sidebarToggleTarget?: HTMLElement | null;
  headerRoomsAction?: RefObject<(() => void) | null>;
  headerRoomAction?: RefObject<(() => void) | null>;
  conversationOpenAction?: RefObject<(() => void) | null>;
  onRoomViewActiveChange?: (active: boolean) => void;
  roomsOverview?: (
    close: () => void,
    onNavigate: (page: SitePage) => void,
    enter: (update: () => void) => void,
  ) => ReactNode;
  sitePage: (
    page: SitePage,
    onNavigate: (page: SitePage | "rooms") => void,
  ) => ReactNode;
  onLeave?: () => void;
  // Absent or null means the room has no limit.
  maxMembers?: number | null;
  session: Session;
  ownGuestIds: string[];
  connected: boolean;
  members: Member[];
  messages: ChatMessage[];
  roomCheckpoint?: { roomSlug: string; cursor: string | null } | null;
  onRoomObserved?: (
    checkpoint: { roomSlug: string; cursor: string | null },
    messages: readonly ChatMessage[],
  ) => void;
  announcements: Announcement[];
  events: RoomEvent[];
  // Whether the room's log also tells who came and went.
  showMovements: boolean;
  // How many remembered messages are older than those here, and whether any such have been fetched.
  messageHistory?: { older: number; paged: boolean };
  onLoadOlder?: () => void;
  error: string | null;
  retryAfterSeconds: number | null;
  // Removes the room's error, when the guest closes its message.
  onClearError: () => void;
  onSend: (text: string, replyTo?: string) => Promise<boolean>;
  onReact: (messageId: string, emoji: string) => void;
  onReport: (
    messageId: string,
    reason: ReportReason,
    note?: string,
    messageIds?: string[],
    key?: string,
  ) => Promise<ActionResult>;
  onReportWithdrawn?: (guestId: string) => void;
  onAnnounce: (text: string) => Promise<AnnounceResult>;
  direct: DirectApi;
  typing: TypingApi;
  // When the guest is disconnected for doing nothing, once they have been warned (milliseconds since 1970).
  idleDeadline: number | null;
}

export function ChatRoom(props: ChatRoomProps) {
  const scrollRef = useRef<HTMLElement | null>(null);
  const [scrollViewport, setScrollViewport] = useState<HTMLElement | null>(
    null,
  );
  const registerScrollViewport = useCallback(
    (viewport: HTMLElement | null, previous: HTMLElement | null) => {
      if (viewport || scrollRef.current === previous) {
        scrollRef.current = viewport;
        setScrollViewport(viewport);
      }
    },
    [],
  );
  return (
    <ChatScrollContext.Provider value={scrollViewport}>
      <ChatScrollRegistrationContext.Provider value={registerScrollViewport}>
        <ChatRoomContent {...props} scrollRef={scrollRef} />
      </ChatScrollRegistrationContext.Provider>
    </ChatScrollContext.Provider>
  );
}

function ChatRoomContent({
  scrollRef,
  roomSlug,
  roomName,
  introName,
  roomTheme = "casual",
  roomCategoryName,
  roomHistory,
  currentRoomActions,
  roomHistoryError,
  onRoomInteraction,
  sidebarOpen = true,
  membersOpen,
  onMembersOpenChange,
  onMembersVisibleChange,
  focusSidebar = false,
  unreadCount = 0,
  sidebarToggleTarget,
  headerRoomsAction,
  headerRoomAction,
  conversationOpenAction,
  onRoomViewActiveChange,
  roomsOverview,
  sitePage,
  onLeave,
  maxMembers,
  session,
  ownGuestIds,
  connected,
  members,
  messages,
  roomCheckpoint,
  onRoomObserved,
  announcements,
  events,
  showMovements,
  messageHistory,
  onLoadOlder,
  error,
  retryAfterSeconds,
  onClearError,
  onSend,
  onReact,
  onReport,
  onReportWithdrawn,
  onAnnounce,
  direct,
  typing,
  idleDeadline,
}: ChatRoomProps & {
  scrollRef: RefObject<HTMLElement | null>;
}) {
  const { t } = useTranslation();
  const currentRoomHistory =
    roomHistory?.find((room) => room.slug === roomSlug) ?? currentRoomActions;
  const present = useIsPresent();
  const memberFeatures = useMemberFeatures();
  const [keyboardPanel, setKeyboardPanel] = useState(false);
  const [mobilePanelOpen, setMobilePanelOpen] = useState(false);
  const mobilePanel = useRef<HTMLElement>(null);
  const switchingRoom = useRef(false);
  useEffect(() => {
    if (!mobilePanelOpen || !keyboardPanel) return;
    mobilePanel.current
      ?.querySelector<HTMLInputElement>("input")
      ?.focus({ preventScroll: true });
  }, [mobilePanelOpen, keyboardPanel]);
  useEffect(() => {
    if (typeof matchMedia !== "function") return;
    const media = matchMedia("(max-width: 700px)");
    const resize = (event: MediaQueryListEvent) => {
      if (!event.matches) setMobilePanelOpen(false);
    };
    media.addEventListener("change", resize);
    return () => media.removeEventListener("change", resize);
  }, []);
  const location = useLocation();
  const navigate = useNavigate();
  const openGuestId = direct.active?.guestId ?? null;
  const memberConversation = memberFeatures?.conversation;
  const memberConversationOpen = !!memberConversation;
  const memberConversationTarget = memberFeatures?.conversationTarget ?? null;
  const ui = useReloadUiContext();
  const view = new URLSearchParams(location.search).get("view");
  const openSitePage =
    view === "terms" || view === "privacy" || view === "about" ? view : null;
  const roomsOpen =
    view === "rooms" ||
    overviewRoomSlug(location.pathname, location.state) === roomSlug ||
    (!openSitePage && ui?.menu === "rooms");
  const [scenarioRoomId, setScenarioRoomId] = useState<string | null>(null);
  const scenarioRoom =
    !roomsOpen && !openSitePage
      ? roomHistory?.find(
          (room) => room.slug === scenarioRoomId && room.scenarioMessages,
        )
      : undefined;
  const mainViewOpen = roomsOpen || openSitePage !== null || !!scenarioRoom;
  const privateOpen = !!openGuestId || memberConversationOpen;
  const membersVisible = membersOpen && !privateOpen && !mainViewOpen;
  const membersVisibleRef = useRef(membersVisible);
  membersVisibleRef.current = membersVisible;
  const [membersContentVisible, setMembersContentVisible] =
    useState(membersVisible);
  if (membersVisible && !membersContentVisible) setMembersContentVisible(true);
  function setMembersOpen(open: boolean) {
    onMembersOpenChange(open);
    onMembersVisibleChange(open && !privateOpen && !mainViewOpen);
  }
  const desktopPanel = useRef<HTMLElement>(null);
  const previousSidebarOpen = useRef(sidebarOpen);
  useEffect(() => {
    if (sidebarOpen && !previousSidebarOpen.current && focusSidebar) {
      desktopPanel.current
        ?.querySelector<HTMLInputElement>("input")
        ?.focus({ preventScroll: true });
    }
    previousSidebarOpen.current = sidebarOpen;
  }, [sidebarOpen, focusSidebar]);
  const names = useIdentityNames();
  const draftKey = `composer:${roomSlug}:public`;
  const composer = useComposer(draftKey);
  const currentDraft = useRef(composer.message);
  currentDraft.current = composer.message;
  // The message the guest is reporting, and who wrote it, while the dialog asks why.
  const [reporting, setReporting] = useState<{
    author: Partner;
    message?: {
      id: string;
      text: string;
      sentAt: string;
      report?: MessageReport;
    };
  } | null>(null);
  const items = withDirect(
    timeline(messages, showMovements ? events : [], announcements),
    direct.threads,
  );
  // A moderator can send what is written as an announcement to everybody.
  const isModerator =
    session.role === "moderator" &&
    !(
      session.admin &&
      !session.actAsModerator &&
      session.adminRooms?.some((room) => room.slug === roomSlug)
    );
  const [announce, setAnnounce] = useState(false);
  const [announceFailure, setAnnounceFailure] = useState<
    AnnounceResult & { ok: false }
  >();
  useRetryCountdown(announceFailure, setAnnounceFailure);
  const announceWaiting =
    announceFailure?.error === "rate_limited" &&
    announceFailure.retryAfterSeconds;
  const canWrite = connected;
  const [replyId, setReplyId] = useState<string | null>(null);
  const replyTarget = messages.find(
    (message) => message.id === replyId && !message.banned,
  );
  const [blockFailure, setBlockFailure] = useState<
    ActionResult & { ok: false }
  >();
  const [messageActionFailure, setMessageActionFailure] = useState<{
    error: string;
    name: string;
  } | null>(null);

  // Every message is a stop for the arrow keys, the only way to move through a long chat without a mouse; the notices
  // between them have nothing to read or do.
  const navIds = items.flatMap((item) =>
    item.kind === "announcement"
      ? [`announcement:${item.announcement.id}`]
      : item.kind === "event" || item.kind === "notice"
        ? []
        : [item.message.id],
  );
  const rows = useRowNavigation(navIds);

  // Follow new messages only while the guest is at the end of the conversation.
  const atBottom = useRef(true);
  const root = useRef<HTMLElement>(null);
  const chatColumn = useRef<HTMLDivElement>(null);
  const membersPanel = useRef<HTMLElement>(null);
  const focusMembers = useRef(false);
  useLayoutEffect(() => {
    if (!membersVisible || !focusMembers.current) return;
    focusMembers.current = false;
    if (membersPanel.current)
      firstFocusable(membersPanel.current)?.focus({ preventScroll: true });
  }, [membersVisible]);
  const scrollViewport = useContext(ChatScrollContext);
  const sidebarLayout = useRef<{
    open: boolean;
    membersVisible: boolean;
    positions: Map<HTMLElement, { left: number; width: number }>;
  } | null>(null);
  const sidebarAnimations = useRef<Animation[]>([]);
  const membersAnimation = useRef<Animation | null>(null);
  const sidebarAnimationFrame = useRef<number | null>(null);
  const stopSidebarAnimations = useCallback(() => {
    if (sidebarAnimationFrame.current !== null)
      cancelAnimationFrame(sidebarAnimationFrame.current);
    sidebarAnimationFrame.current = null;
    sidebarAnimations.current.forEach((animation) => animation.cancel());
    sidebarAnimations.current = [];
    membersAnimation.current = null;
  }, []);
  useLayoutEffect(() => {
    if (!chatColumn.current || !desktopPanel.current || !membersPanel.current)
      return;
    const elements = [chatColumn.current, desktopPanel.current];
    const positions = elements.map((element) => {
      const style = getComputedStyle(element);
      const translate =
        !style.transform || style.transform === "none"
          ? 0
          : new DOMMatrixReadOnly(style.transform).m41;
      const bounds = element.getBoundingClientRect();
      return {
        element,
        left: bounds.left - translate,
        width: bounds.width,
        translate,
      };
    });
    const previous = sidebarLayout.current;
    sidebarLayout.current = {
      open: sidebarOpen,
      membersVisible,
      positions: new Map(
        positions.map(({ element, left, width }) => [element, { left, width }]),
      ),
    };
    if (
      !previous ||
      (previous.open === sidebarOpen &&
        previous.membersVisible === membersVisible)
    )
      return;
    if (
      elements.some((element) => typeof element.animate !== "function") ||
      ((previous.membersVisible !== membersVisible ||
        membersAnimation.current) &&
        typeof membersPanel.current.animate !== "function")
    ) {
      if (!membersVisible) setMembersContentVisible(false);
      return;
    }
    const membersChanged = previous.membersVisible !== membersVisible;
    const membersFrom = membersAnimation.current
      ? new DOMMatrixReadOnly(getComputedStyle(membersPanel.current).transform)
          .m41
      : membersVisible
        ? membersPanel.current.getBoundingClientRect().width
        : 0;
    const animateMembers = membersChanged || Boolean(membersAnimation.current);
    stopSidebarAnimations();
    if (
      getComputedStyle(desktopPanel.current).display === "none" ||
      typeof window.matchMedia !== "function" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      if (!membersVisible) setMembersContentVisible(false);
      return;
    }
    sidebarAnimations.current = positions.flatMap(
      ({ element, left, width, translate }) => {
        const before = previous.positions.get(element);
        if (!before) return [];
        const offset = before.left + translate - left;
        const animation = element.animate(
          [
            {
              transform: `translateX(${offset}px)`,
              ...(element === chatColumn.current && before.width !== width
                ? { width: `${before.width}px` }
                : {}),
            },
            {
              transform: "translateX(0)",
              ...(element === chatColumn.current && before.width !== width
                ? { width: `${width}px` }
                : {}),
            },
          ],
          { duration: 200, easing: "cubic-bezier(0.4, 0, 0.2, 1)" },
        );
        animation.pause();
        animation.currentTime = 0;
        return animation;
      },
    );
    if (animateMembers) {
      const panel = membersPanel.current;
      const animation = panel.animate(
        [
          { transform: `translateX(${membersFrom}px)` },
          {
            transform: `translateX(${membersVisible ? 0 : panel.getBoundingClientRect().width}px)`,
          },
        ],
        { duration: 200, easing: "cubic-bezier(0.4, 0, 0.2, 1)" },
      );
      animation.pause();
      animation.currentTime = 0;
      animation.onfinish = () => {
        if (membersAnimation.current === animation) {
          membersAnimation.current = null;
          if (!membersVisibleRef.current) setMembersContentVisible(false);
        }
      };
      membersAnimation.current = animation;
      sidebarAnimations.current.push(animation);
    }
    // Start the columns together after the commit.
    sidebarAnimationFrame.current = requestAnimationFrame(() => {
      sidebarAnimationFrame.current = null;
      const startTime = document.timeline.currentTime;
      for (const animation of sidebarAnimations.current) {
        animation.play();
        animation.startTime = startTime;
      }
    });
  }, [sidebarOpen, membersVisible, stopSidebarAnimations]);
  useEffect(() => {
    let width = root.current?.getBoundingClientRect().width;
    const reset = () => {
      stopSidebarAnimations();
      if (sidebarLayout.current && chatColumn.current && desktopPanel.current)
        sidebarLayout.current.positions = new Map(
          [chatColumn.current, desktopPanel.current].map((element) => [
            element,
            {
              left: element.getBoundingClientRect().left,
              width: element.getBoundingClientRect().width,
            },
          ]),
        );
      if (!membersVisibleRef.current) setMembersContentVisible(false);
    };
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      if (entry.contentRect.width === width) return;
      width = entry.contentRect.width;
      reset();
    });
    if (root.current) observer.observe(root.current);
    const reducedMotion =
      typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-reduced-motion: reduce)")
        : null;
    reducedMotion?.addEventListener("change", reset);
    return () => {
      observer.disconnect();
      reducedMotion?.removeEventListener("change", reset);
      stopSidebarAnimations();
    };
  }, [stopSidebarAnimations]);
  // Whether it is exactly at its end, which only then follows the page getting longer.
  const pinned = useRef(true);
  const hover = useRef<{
    following: boolean;
    scrolled: boolean;
    top: number;
    seen: Set<string>;
  } | null>(null);
  const latestMessageIds = useRef<string[]>([]);
  const [pauseFollowing, setPauseFollowing] = useState(false);
  const [newMessageCount, setNewMessageCount] = useState(0);
  const scrollToEnd = useCallback(() => {
    if (hover.current || root.current?.closest("[inert]")) return;
    const page = scrollRef.current;
    if (page) page.scrollTop = page.scrollHeight;
  }, [scrollRef]);
  useEffect(() => {
    const element = root.current;
    const reading = () => {
      atBottom.current = false;
      pinned.current = false;
    };
    const followedReaction = () => {
      if (hover.current) hover.current.top = scrollRef.current?.scrollTop ?? 0;
      atBottom.current = true;
      pinned.current = true;
    };
    element?.addEventListener(MESSAGE_READING_EVENT, reading);
    element?.addEventListener(REACTION_FOLLOW_EVENT, followedReaction);
    return () => {
      element?.removeEventListener(MESSAGE_READING_EVENT, reading);
      element?.removeEventListener(REACTION_FOLLOW_EVENT, followedReaction);
    };
  }, [scrollRef]);
  useEffect(() => {
    const page = scrollViewport;
    if (!page) return;
    let viewportHeight = page.clientHeight;
    let contentHeight = page.scrollHeight;
    const update = () => {
      if (
        page.clientHeight !== viewportHeight ||
        page.scrollHeight !== contentHeight
      ) {
        viewportHeight = page.clientHeight;
        contentHeight = page.scrollHeight;
        if (pinned.current) scrollToEnd();
      }
      const distance = page.scrollHeight - page.scrollTop - page.clientHeight;

      if (hover.current && Math.abs(page.scrollTop - hover.current.top) > 1)
        hover.current.scrolled = true;
      atBottom.current = distance < 120;
      pinned.current = distance < 2;
    };

    page.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      page.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [scrollViewport, scrollToEnd]);

  // Keep the end visible as messages or the conversation viewport change size.
  useEffect(() => {
    if (typeof ResizeObserver === "undefined" || !scrollViewport) return;

    const observer = new ResizeObserver(() => {
      if (pinned.current) scrollToEnd();
    });
    observer.observe(scrollViewport);
    const content = scrollViewport.querySelector(".scroll-content");
    if (content) observer.observe(content);
    scrollToEnd();

    return () => observer.disconnect();
  }, [scrollViewport, scrollToEnd]);

  // The sticky message bar covers the page's end, so scrolling the last item into view would stop short of it.
  const [mainViewCycle, setMainViewCycle] = useState({
    open: mainViewOpen,
    generation: 0,
  });
  if (mainViewCycle.open !== mainViewOpen) {
    setMainViewCycle({
      open: mainViewOpen,
      generation: mainViewCycle.generation + (mainViewOpen ? 1 : 0),
    });
  }
  const [chatHidden, setChatHidden] = useState(mainViewOpen);
  if (!mainViewOpen && chatHidden) setChatHidden(false);
  const [chatAnimating, setChatAnimating] = useState(false);
  const [pendingConversation, setPendingConversation] = useState<string | null>(
    null,
  );
  const hasMounted = useRef(false);
  const roomEntryInProgress = useRef(false);
  const navigatingToMainView = useRef(false);
  const revealingConversation = useRef(false);
  useLayoutEffect(() => {
    hasMounted.current = true;
  }, []);
  function setMainView(
    next: SitePage | "rooms" | null,
    preserveConversation = false,
  ) {
    if (next) {
      activeRoomEntry?.skipTransition();
      releaseRoomEntry?.();
    }
    if (!preserveConversation && pendingConversation) {
      setPendingConversation(null);
      memberFeatures?.closeConversation();
    }
    if (!next) setScenarioRoomId(null);
    if (
      next === (openSitePage ?? (roomsOpen ? "rooms" : null)) &&
      ui?.menu !== "rooms" &&
      !(next === null && navigatingToMainView.current)
    )
      return;
    const params = new URLSearchParams(location.search);
    if (next) {
      navigatingToMainView.current = true;
      if (next === "rooms") params.delete("view");
      else params.set("view", next);
      params.delete("chat");
    } else {
      params.delete("view");
      if (preserveConversation)
        privateAddress.current = {
          room: roomSlug,
          address: params.get("chat"),
          target: null,
        };
      else if (navigatingToMainView.current && privateAddress.current)
        privateAddress.current = {
          ...privateAddress.current,
          address: params.get("chat"),
        };
      navigatingToMainView.current = false;
      if (mainViewOpen && !ui?.privateChat && !preserveConversation) {
        startTransition(() => {
          direct.close();
          memberFeatures?.closeConversation();
        });
      }
    }
    if (params.get("menu") === "rooms") params.delete("menu");
    if (ui?.menu === "rooms") ui.closeMenu("rooms");
    navigate(
      {
        pathname: next === "rooms" ? LOBBY_PATH : roomPath(roomSlug),
        search: params.size ? `?${params}` : "",
        hash: location.hash,
      },
      {
        preventScrollReset: true,
        state: next === "rooms" ? { overviewRoom: roomSlug } : null,
      },
    );
  }
  function enterRoom(update: () => void) {
    const outgoing = mainViewOpen
      ? root.current?.querySelector<HTMLElement>(
          '[data-main-view]:not([aria-hidden="true"])',
        )
      : chatColumn.current;
    if (
      !outgoing ||
      !document.startViewTransition ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      setMainView(null);
      update();
      return;
    }

    activeRoomEntry?.skipTransition();
    releaseRoomEntry?.();
    const previousTransitioning = outgoing.getAttribute(
      "data-page-transitioning",
    );
    outgoing.dataset.pageTransitioning = "";
    outgoing.style.viewTransitionName = "room-entry";
    roomEntryInProgress.current = true;
    setViewTransitionTiming();
    let incoming: HTMLElement | null = null;
    const transition = document.startViewTransition({
      types: ["room-entry"],
      update: () => {
        flushSync(() =>
          withoutChatTransition(() => {
            setMainView(null);
            update();
          }),
        );
        incoming = document.querySelector<HTMLElement>("[data-chat-view]");
        if (incoming) {
          incoming.style.viewTransitionName = "room-entry";
          incoming.style.opacity = "1";
        }
      },
    });
    activeRoomEntry = transition;
    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      roomEntryInProgress.current = false;
      outgoing.style.removeProperty("view-transition-name");
      if (previousTransitioning === null)
        outgoing.removeAttribute("data-page-transitioning");
      else
        outgoing.setAttribute("data-page-transitioning", previousTransitioning);
      incoming?.style.removeProperty("view-transition-name");
      if (activeRoomEntry === transition) {
        activeRoomEntry = undefined;
        releaseRoomEntry = undefined;
      }
    };
    releaseRoomEntry = cleanup;
    void transition.ready.catch((error: unknown) => {
      if (!(error instanceof DOMException && error.name === "AbortError"))
        console.error("Could not animate room navigation", error);
    });
    void transition.finished.then(cleanup, (error: unknown) => {
      cleanup();
      console.error("Could not finish room navigation", error);
    });
  }
  useLayoutEffect(() => {
    if (!headerRoomsAction || !present) return;
    const open = () => {
      setMobilePanelOpen(false);
      setMembersOpen(false);
      setMainView("rooms");
    };
    headerRoomsAction.current = open;
    return () => {
      if (headerRoomsAction.current === open) headerRoomsAction.current = null;
    };
  });
  const revealPrivateConversation = useEffectEvent(() => {
    if (revealingConversation.current) return;
    if (pendingConversation) {
      const target = memberConversationTarget
        ? `member:${memberConversationTarget}`
        : openGuestId
          ? `direct:${openGuestId}`
          : null;
      if (target === pendingConversation) {
        revealingConversation.current = true;
        setPendingConversation(null);
        setMainView(null, true);
      }
      return;
    }
    if (
      !navigatingToMainView.current &&
      mainViewOpen &&
      (openGuestId || memberConversationTarget)
    )
      setMainView(null);
  });
  useLayoutEffect(() => {
    revealPrivateConversation();
  }, [openGuestId, memberConversationTarget, pendingConversation]);
  useLayoutEffect(() => {
    if (!mainViewOpen) revealingConversation.current = false;
  }, [mainViewOpen]);
  const [canReturnToRoom, setCanReturnToRoom] = useState(false);
  const privateAddress = useRef<{
    room: string;
    address: string | null;
    target: string | null;
  } | null>(null);
  useEffect(() => {
    if (!ui?.ready || !connected || !present) return;
    if (pendingConversation) return;
    if (navigatingToMainView.current) {
      if (!mainViewOpen || (privateOpen && !chatHidden)) return;
      navigatingToMainView.current = false;
      if (privateOpen) {
        privateAddress.current = {
          room: roomSlug,
          address: ui.privateChat,
          target: null,
        };
        direct.close();
        memberFeatures?.closeConversation();
        return;
      }
    }
    if (
      mainViewOpen &&
      !ui.privateChat &&
      (openGuestId || memberConversationTarget)
    )
      return;
    const target = memberConversationTarget
      ? `member:${memberConversationTarget}`
      : openGuestId
        ? `direct:${openGuestId}`
        : null;
    const previous = privateAddress.current;
    const address = ui.privateChat;
    privateAddress.current = { room: roomSlug, address, target };
    if (
      !previous ||
      previous.room !== roomSlug ||
      previous.address !== address
    ) {
      if (address === target) return;
      if (!address) {
        if (!previous && target) {
          ui.setPrivateChat(target, true);
          return;
        }
        direct.close();
        memberFeatures?.closeConversation();
      } else if (address.startsWith("member:") && address.slice(7)) {
        if (!memberFeatures) {
          privateAddress.current = previous;
          return;
        }
        memberFeatures.openConversation(address.slice(7));
      } else if (address.startsWith("direct:") && address.slice(7)) {
        const id = address.slice(7);
        const partner =
          direct.threads.find((thread) => thread.guestId === id) ??
          members.find((member) => member.guestId === id);
        if (!partner) {
          privateAddress.current = previous;
          return;
        }
        setCanReturnToRoom(false);
        transitionChat(() => {
          memberFeatures?.closeConversation();
          direct.open({
            ...partner,
            role: partner.role ?? "guest",
            avatar: partner.avatar ?? PLAIN_AVATAR,
          });
        });
      } else {
        ui.setPrivateChat(null, true);
      }
    } else if (previous.target !== target && address !== target) {
      ui.setPrivateChat(target);
    }
  }, [
    ui,
    connected,
    present,
    mainViewOpen,
    chatHidden,
    privateOpen,
    pendingConversation,
    roomSlug,
    memberConversationTarget,
    openGuestId,
    memberFeatures,
    direct,
    members,
  ]);
  const rememberConversationOrigin = () => {
    setCanReturnToRoom(!mainViewOpen && !privateOpen && !ui?.privateChat);
  };
  useLayoutEffect(() => {
    if (!conversationOpenAction || !present) return;
    conversationOpenAction.current = rememberConversationOrigin;
    return () => {
      if (conversationOpenAction.current === rememberConversationOrigin)
        conversationOpenAction.current = null;
    };
  });
  useEffect(() => {
    if (
      privateOpen ||
      mainViewOpen ||
      !roomCheckpoint ||
      roomCheckpoint.roomSlug !== roomSlug ||
      !onRoomObserved
    )
      return;
    const observe = () => {
      if (document.visibilityState === "visible")
        onRoomObserved(roomCheckpoint, messages);
    };
    observe();
    document.addEventListener("visibilitychange", observe);
    return () => document.removeEventListener("visibilitychange", observe);
  }, [
    privateOpen,
    mainViewOpen,
    roomCheckpoint,
    roomSlug,
    messages,
    onRoomObserved,
  ]);
  const syncRoomViewActive = useEffectEvent((active: boolean) =>
    onRoomViewActiveChange?.(active),
  );
  useEffect(() => {
    syncRoomViewActive(present && !privateOpen && !mainViewOpen);
    return () => syncRoomViewActive(false);
  }, [present, privateOpen, mainViewOpen]);
  const syncMembersVisible = useEffectEvent(onMembersVisibleChange);
  useEffect(() => {
    syncMembersVisible(membersVisible);
    return () => syncMembersVisible(false);
  }, [membersVisible]);
  latestMessageIds.current =
    direct.active && !memberConversation
      ? direct.active.entries
          .filter((entry) => !isStatus(entry))
          .map((entry) => entry.id)
      : privateOpen
        ? []
        : items.flatMap((item) =>
            item.kind === "message" || item.kind === "direct"
              ? [item.message.id]
              : [],
          );
  const changeHover = (hovering: boolean) => {
    if (hovering) {
      if (hover.current) return;
      hover.current = {
        following: atBottom.current,
        scrolled: false,
        top: scrollRef.current?.scrollTop ?? 0,
        seen: new Set(latestMessageIds.current),
      };
      setPauseFollowing(true);
    } else {
      const previous = hover.current;
      hover.current = null;
      setPauseFollowing(false);
      setNewMessageCount(0);
      if (previous?.following && !previous.scrolled) {
        atBottom.current = true;
        pinned.current = true;
        scrollToEnd();
      }
    }
  };
  useLayoutEffect(() => {
    if (!hover.current) return;
    let added = 0;
    // Older messages that were fetched come before what was here already, and are not new.
    const ids = latestMessageIds.current;
    const known = ids.findIndex((id) => hover.current?.seen.has(id));
    for (const [index, id] of ids.entries()) {
      if (!hover.current.seen.has(id)) {
        hover.current.seen.add(id);
        if (index > known) added++;
      }
    }
    if (added) setNewMessageCount((count) => count + added);
  }, [messages, direct.threads, openGuestId, memberConversation]);
  const closeDirect = direct.close;
  useEffect(() => {
    if (memberConversation && openGuestId) closeDirect();
  }, [memberConversation, openGuestId, closeDirect]);
  useLayoutEffect(() => {
    if (atBottom.current) scrollToEnd();
  }, [messages, events, showMovements, direct.threads, scrollToEnd]);

  // Fetched older messages go above, so the message that was first is kept where it was on screen. The log measures its
  // rows over the next few frames, and the older messages may join that message's row, so it is held until then.
  const olderPlace = useRef<{ id: string; top: number } | null>(null);
  useEffect(() => {
    const place = olderPlace.current;
    const page = scrollRef.current;
    if (!place || !page || messages[0]?.id === place.id) return;
    olderPlace.current = null;
    revealMessage(page, place.id, () => {
      let frames = 10;
      const hold = () => {
        const message = page.querySelector(
          `[data-nav-id="${CSS.escape(place.id)}"]`,
        );
        if (message)
          page.scrollTop += message.getBoundingClientRect().top - place.top;
        if (--frames) requestAnimationFrame(hold);
      };
      requestAnimationFrame(hold);
    });
  }, [messages, scrollRef]);

  const previousConversation = useRef(memberConversationTarget ?? openGuestId);
  useLayoutEffect(() => {
    const target = memberConversationTarget ?? openGuestId;
    const changed = previousConversation.current !== target;
    previousConversation.current = target;
    dropHeldScroll();
    hover.current = null;
    setPauseFollowing(false);
    setNewMessageCount(0);
    atBottom.current = true;
    pinned.current = true;
    scrollToEnd();
    setBlockFailure(undefined);
    if (changed) focusMessageBox();
  }, [openGuestId, memberConversationTarget, scrollToEnd]);
  async function setBlocked(guestId: string, blocked: boolean) {
    const result = await direct.setBlocked(guestId, blocked);
    setBlockFailure(result.ok ? undefined : result);
    return result;
  }

  async function handleSubmit(event: SubmitEvent) {
    event.preventDefault();

    if (announce && isModerator) {
      const text = composer.text.trim();
      if (!text) return;

      const result = await onAnnounce(text);
      if (result.ok) {
        composer.clear();
        setAnnounceFailure(undefined);
        setAnnounce(false);
      } else {
        setAnnounceFailure(result);
      }
      return;
    }

    const value = composer.message;
    if (!value || !canWrite) return;
    atBottom.current = true;
    const answered = replyTarget?.id;
    if (await onSend(value, answered)) {
      if (currentDraft.current === value) composer.clear();
      setReplyId((current) => (current === answered ? null : current));
    }
  }

  function chooseSendMode(active: boolean) {
    setAnnounce(active);
    setAnnounceFailure(undefined);
    focusMessageBox();
  }

  // Other people in the room.
  const recipients: Partner[] = [
    ...members
      .filter((member) => member.guestId !== session.guestId)
      .map((member) => ({
        guestId: member.guestId,
        nickname: member.nickname,
        role: member.role ?? "guest",
        avatar: member.avatar ?? PLAIN_AVATAR,
        ...(member.picture ? { picture: member.picture } : {}),
      })),
  ];

  function openConversation(partner: Partner) {
    rememberConversationOrigin();
    const offlineSimulatedMember =
      partner.role === "member" &&
      connected &&
      !direct.isPresent(partner.guestId) &&
      memberFeatures?.simulation?.targetFor(partner.guestId) != null;
    const isMember =
      memberFeatures?.canOpenProfile(partner.guestId) || offlineSimulatedMember;
    if (mainViewOpen || navigatingToMainView.current) {
      navigatingToMainView.current = false;
      setPendingConversation(
        isMember
          ? `member:${memberFeatures?.simulation?.targetFor(partner.guestId) ?? partner.guestId}`
          : `direct:${partner.guestId}`,
      );
    }
    if (isMember) {
      memberFeatures?.openConversation(partner.guestId);
      return;
    }
    transitionChat(() => {
      if (memberConversation) memberFeatures?.closeConversation();
      direct.open(partner);
    });
  }

  function closeConversation() {
    transitionChat(direct.close);
  }

  function showMobileChats() {
    setMembersOpen(false);
    setMobilePanelOpen(true);
  }

  // Whether somebody is in the room; while the connection is down nobody can be told to have left.
  const hasLeft = (guestId: string) => connected && !direct.isPresent(guestId);

  // The stop of the arrow keys, for the group it is in; the others are told there is none, so that they are not drawn
  // again each time it moves (it follows the newest message).
  const stopIn = (entries: { message: { id: string } }[]) =>
    entries.some(({ message }) => message.id === rows.stopId)
      ? rows.stopId
      : null;

  // What the rows call, always as it is now: a row is only drawn again when what it shows has changed, not for a new
  // function, so what it holds must not go stale.
  const act = useRef({
    openConversation,
    markRead: direct.markRead,
    setBlocked: direct.setBlocked,
    react: direct.react,
    onReact,
  });
  act.current = {
    openConversation,
    markRead: direct.markRead,
    setBlocked: direct.setBlocked,
    react: direct.react,
    onReact,
  };
  const openConversationStable = useCallback(
    (partner: Partner) => act.current.openConversation(partner),
    [],
  );

  const knownPeople = useRef<{ room: string; people: Map<string, Member> }>({
    room: roomSlug,
    people: new Map(),
  });
  const mentions = useMemo<MentionsValue>(() => {
    if (knownPeople.current.room !== roomSlug)
      knownPeople.current = { room: roomSlug, people: new Map() };
    const known = knownPeople.current.people;
    for (const message of messages) {
      if (message.guestId && !known.has(message.guestId))
        known.set(message.guestId, message);
    }
    for (const person of members) known.set(person.guestId, person);
    while (known.size > 500) {
      const oldest = known.keys().next().value;
      if (oldest === undefined) break;
      known.delete(oldest);
    }
    return { people: [...known.values()], selfGuestId: session.guestId };
  }, [members, messages, roomSlug, session.guestId]);

  const staffReportRequest = useMemo<MemberRequest | undefined>(() => {
    if (!present || !connected || !session.resumeSecret) return undefined;
    const credential = `guest:${session.guestId}.${session.resumeSecret}`;
    return (command, signal) => memberAction(credential, command, signal);
  }, [present, connected, session.guestId, session.resumeSecret]);
  const [personReportRevision, setPersonReportRevision] = useState(0);
  const hasRealReportTarget = hasStaffReportTarget(
    [...members, ...messages, ...direct.threads, ...direct.blockedPeople],
    session.guestId,
    memberFeatures?.simulation?.isMember,
  );
  const peopleLists = useSidebarPeople(
    memberFeatures?.request,
    memberFeatures?.simulationFavoritesOnly ?? false,
    memberFeatures?.revision ?? 0,
    memberFeatures?.chatsRevision ?? 0,
    memberFeatures?.favoritesRevision ?? 0,
    // A member without member features is signing out; their session is already revoked.
    (!memberFeatures && session.role !== "member") ||
      (memberFeatures?.simulation && hasRealReportTarget)
      ? staffReportRequest
      : undefined,
    personReportRevision,
  );
  const publicReports = messages.flatMap((message) =>
    message.report && !message.banned
      ? [
          {
            ...message.report,
            target:
              memberFeatures?.simulation?.targetFor(message.guestId) ??
              message.guestId,
            nickname: message.nickname,
            legacy: true,
            messages: [
              {
                kind: "room" as const,
                roomSlug: message.roomSlug,
                key: message.id,
                text: message.text,
                sentAt: message.sentAt,
              },
            ],
          },
        ]
      : [],
  );
  const personReports = normalizePersonReports([
    ...peopleLists.reports.values,
    ...peopleLists.staffReports.values,
    ...publicReports,
  ]);
  const peopleState = new Map(
    sidebarPeople({
      members,
      threads: direct.threads,
      chats: peopleLists.chats.values,
      favorites: peopleLists.favorites.values,
      blocked: peopleLists.blocked.values,
      reports: personReports,
      simulationPerson: memberFeatures?.simulation?.personFor,
    }).map((person) => [person.person.guestId, person]),
  );
  const reportedIds = new Set(
    personReports.map(
      (report) =>
        memberFeatures?.simulation?.personFor(report.target)?.guestId ??
        report.target,
    ),
  );
  const statusFor = (guestId: string) => ({
    favorite: peopleState.get(guestId)?.favorite ?? false,
    blocked:
      direct.blockedIds.includes(guestId) ||
      (peopleState.get(guestId)?.blocked ?? false) ||
      reportedIds.has(guestId),
    reported: reportedIds.has(guestId),
  });

  function openCurrentRoom() {
    if (mainViewOpen || navigatingToMainView.current) setMainView(null);
    if (privateOpen) {
      transitionChat(() => {
        direct.close();
        memberFeatures?.closeConversation();
      });
    }
  }

  useLayoutEffect(() => {
    if (!headerRoomAction || !present) return;
    const open = () => {
      setMobilePanelOpen(false);
      setMembersOpen(false);
      openCurrentRoom();
    };
    headerRoomAction.current = open;
    return () => {
      if (headerRoomAction.current === open) headerRoomAction.current = null;
    };
  });

  function peoplePanel(
    close?: () => void,
    mode: "chats" | "members" = "chats",
  ) {
    return (
      <RoomPanel
        mode={mode}
        roomsSelected={Boolean(roomsOpen)}
        selectedPerson={
          !mainViewOpen ? (openGuestId ?? memberConversationTarget) : null
        }
        onClose={mode === "members" ? close : undefined}
        currentRoom={{
          name: `${roomCategoryName} · ${roomName}`,
          theme: roomTheme,
          selected: !privateOpen && !mainViewOpen,
          lastWroteAt: messages
            .filter(
              (message) =>
                ownGuestIds.includes(message.guestId) && !message.banned,
            )
            .map((message) => message.sentAt)
            .sort()
            .at(-1),
          onOpen: () => {
            close?.();
            openCurrentRoom();
          },
        }}
        roomHistory={roomHistory?.map((room) =>
          room.scenarioMessages
            ? {
                ...room,
                selected: scenarioRoom?.slug === room.slug && !privateOpen,
                onOpen: () => {
                  close?.();
                  setMainView(null);
                  withoutChatTransition(() => {
                    direct.close();
                    memberFeatures?.closeConversation();
                  });
                  room.onOpen();
                  setScenarioRoomId(room.slug);
                },
              }
            : room.slug === roomSlug
              ? {
                  ...room,
                  selected: !privateOpen && !mainViewOpen,
                  onOpen: () => {
                    close?.();
                    openCurrentRoom();
                  },
                }
              : {
                  ...room,
                  selected: false,
                  onOpen: async () => {
                    if (switchingRoom.current) return;
                    switchingRoom.current = true;
                    try {
                      await room.onOpen((update) =>
                        enterRoom(() => {
                          direct.close();
                          memberFeatures?.closeConversation();
                          update();
                        }),
                      );
                    } finally {
                      switchingRoom.current = false;
                      close?.();
                    }
                  },
                },
        )}
        roomHistoryError={roomHistoryError}
        onBrowseRooms={
          roomsOverview
            ? () => {
                close?.();
                setMainView("rooms");
                if (root.current)
                  focusAfterNavigation(root.current, () => {
                    const page = root.current?.querySelector<HTMLElement>(
                      '[data-main-view]:not([aria-hidden="true"]) .rooms-overview',
                    );
                    return page ? roomsFocusTarget(page) : null;
                  });
              }
            : undefined
        }
        roomSlug={roomSlug}
        members={members}
        maxMembers={maxMembers}
        selfGuestId={session.guestId}
        threads={direct.threads}
        onOpen={(partner) => {
          close?.();
          openConversationStable(partner);
          if (
            root.current &&
            document.documentElement.dataset.pointer !== "touch"
          ) {
            const target =
              memberFeatures?.simulation?.targetFor(partner.guestId) ??
              partner.guestId;
            focusAfterNavigation(root.current, () =>
              root.current
                ? conversationFocusTarget(root.current, target)
                : null,
            );
          }
        }}
        blockedIds={direct.blockedIds}
        blockedPeople={direct.blockedPeople}
        blockedByIds={direct.blockedByIds}
        onSetBlocked={direct.setBlocked}
        onSetMuted={direct.setMuted}
        onRemoveChat={direct.hideChat}
        staffReportRequest={staffReportRequest}
        peopleLists={{
          ...peopleLists,
          reports: {
            ...peopleLists.reports,
            values: [...peopleLists.reports.values, ...publicReports],
          },
        }}
        onOpenReport={(author) => {
          close?.();
          setReporting({ author });
        }}
        onReportsChanged={() => {
          setPersonReportRevision((value) => value + 1);
          if (mode === "members") onRoomInteraction?.();
        }}
        onReportPerson={
          session.resumeSecret
            ? async (command) => {
                const result = await memberAction(
                  `guest:${session.guestId}.${session.resumeSecret}`,
                  command,
                );
                if (result.kind !== "ok") throw new Error("unavailable");
              }
            : undefined
        }
        onOpenFavorite={(target) => {
          close?.();
          if (mainViewOpen || navigatingToMainView.current) {
            navigatingToMainView.current = false;
            setPendingConversation(
              `member:${memberFeatures?.simulation?.targetFor(target) ?? target}`,
            );
          }
          memberFeatures?.openConversation(target);
          if (
            root.current &&
            document.documentElement.dataset.pointer !== "touch"
          ) {
            const conversationTarget =
              memberFeatures?.simulation?.targetFor(target) ?? target;
            focusAfterNavigation(root.current, () =>
              root.current
                ? conversationFocusTarget(root.current, conversationTarget)
                : null,
            );
          }
        }}
      />
    );
  }

  return (
    <IdentityActionsProvider
      value={{
        selfGuestId: session.guestId,
        onMessage: openConversationStable,
        onSetBlocked: direct.setBlocked,
        onSetMuted: direct.setMuted,
        onViewPersonReport: (author) => setReporting({ author }),
        onActionError: (error, name) =>
          setMessageActionFailure(error ? { error, name } : null),
        blockedIds: direct.blockedIds,
        reportedIds: [...reportedIds],
        blockedByIds: direct.blockedByIds,
        threads: direct.threads,
      }}
    >
      <MentionsProvider value={mentions}>
        <section
          ref={root}
          aria-label={roomName}
          data-sidebar-open={sidebarOpen}
          className={`@container relative grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)] gap-y-4 [--room-sidebar-width:var(--spacing-sidebar)] ${membersVisible ? "[--members-panel-width:var(--room-sidebar-width)]" : "[--members-panel-width:0px]"} ${
            sidebarOpen
              ? "min-[701px]:grid-cols-[var(--room-sidebar-width)_minmax(0,1fr)_var(--members-panel-width)]"
              : "min-[701px]:grid-cols-[0px_minmax(0,1fr)_var(--members-panel-width)]"
          }`}
        >
          <aside
            ref={desktopPanel}
            id={`room-sidebar-${roomSlug}`}
            aria-label={t("room.chats")}
            aria-hidden={!sidebarOpen}
            inert={!sidebarOpen}
            className="panel hidden h-[calc(100dvh-var(--header-height))] border-r border-neutral-800 aria-hidden:pointer-events-none min-[701px]:sticky min-[701px]:top-(--header-height) min-[701px]:col-start-1 min-[701px]:row-start-1 min-[701px]:-mt-4 min-[701px]:block min-[701px]:w-(--room-sidebar-width) min-[701px]:self-start min-[701px]:aria-hidden:-ml-(--room-sidebar-width)"
          >
            {peoplePanel()}
          </aside>
          <>
            <motion.div
              ref={chatColumn}
              data-chat-view=""
              data-page-transitioning={
                chatAnimating || (mainViewOpen && !chatHidden) ? "" : undefined
              }
              aria-hidden={mainViewOpen || undefined}
              inert={mainViewOpen}
              initial={false}
              animate={
                mainViewOpen
                  ? {
                      opacity: 0,
                    }
                  : { opacity: 1 }
              }
              transition={{
                ...VIEW_TRANSITION,
                duration:
                  roomEntryInProgress.current || (mainViewOpen && chatHidden)
                    ? 0
                    : VIEW_TRANSITION.duration,
                delay:
                  mainViewOpen || roomEntryInProgress.current
                    ? 0
                    : VIEW_TRANSITION_INCOMING_DELAY,
              }}
              onAnimationStart={() => setChatAnimating(true)}
              onAnimationComplete={() => {
                setChatHidden(mainViewOpen);
                setChatAnimating(false);
              }}
              className={`col-start-1 row-start-1 flex min-h-0 min-w-0 flex-col overflow-hidden bg-surface-raised px-(--page-gutter) chat-mobile:-mt-4 min-[701px]:col-start-2 min-[701px]:mx-2.5 min-[701px]:-mt-1.5 min-[701px]:mb-2.5 min-[701px]:rounded-event min-[701px]:border min-[701px]:border-solid min-[701px]:border-border-shell ${mainViewOpen && chatHidden ? "invisible" : ""} ${mobilePanelOpen || membersVisible ? "chat-mobile:hidden" : ""}`}
            >
              <div
                className={`relative z-20 -mx-(--page-gutter) space-y-2 bg-surface-raised pb-2 empty:hidden min-[701px]:rounded-t-event min-[701px]:[&>.conversation-header]:rounded-t-event ${privateOpen ? "min-[701px]:pt-4" : ""}`}
              >
                {!privateOpen && (
                  <ConversationHeader
                    title={roomCategoryName}
                    roomTitle={roomName}
                    roomTheme={roomTheme}
                    favorite={Boolean(currentRoomHistory?.favorite)}
                    muted={Boolean(currentRoomHistory?.muted)}
                    blocked={false}
                    reported={false}
                    searching={false}
                    backToRoom={false}
                    avatar={
                      <Avatar
                        kind="room"
                        color="lavender"
                        theme={roomTheme}
                        small
                      />
                    }
                    search={
                      <RoomSearch
                        key={roomSlug}
                        roomSlug={roomSlug}
                        roomName={roomName}
                        messages={messages}
                        threads={direct.threads}
                        ownGuestIds={ownGuestIds}
                      />
                    }
                    actions={
                      currentRoomHistory?.onFavorite ? (
                        <RoomActionMenu
                          name={`${roomCategoryName} · ${roomName}`}
                          content={
                            <MoreHorizontal size={21} aria-hidden="true" />
                          }
                          iconButton
                          alignEnd
                          favorite={Boolean(currentRoomHistory.favorite)}
                          notificationsOff={Boolean(currentRoomHistory.muted)}
                          onFavorite={() => currentRoomHistory.onFavorite?.()}
                          onToggleNotifications={() =>
                            currentRoomHistory.onToggleNotifications?.()
                          }
                          extraActions={
                            onLeave && (
                              <ActionMenuItem onClick={onLeave}>
                                <LogOut aria-hidden="true" size={18} />
                                {t("room.leave")}
                              </ActionMenuItem>
                            )
                          }
                        />
                      ) : (
                        onLeave && (
                          <ActionMenu label={t("room.actions")}>
                            <ActionMenuItem onClick={onLeave}>
                              <LogOut aria-hidden="true" className="size-4" />
                              {t("room.leave")}
                            </ActionMenuItem>
                          </ActionMenu>
                        )
                      )
                    }
                    membersToggle={
                      <IconButton>
                        <button
                          type="button"
                          aria-label={t(
                            membersVisible
                              ? "room.hidePeople"
                              : "room.showPeople",
                          )}
                          aria-expanded={membersVisible}
                          aria-controls={`room-members-${roomSlug}`}
                          onClick={() => {
                            focusMembers.current = !membersOpen;
                            setMembersOpen(!membersOpen);
                          }}
                        >
                          {membersVisible ? (
                            <PanelRightClose aria-hidden="true" size={21} />
                          ) : (
                            <UsersRound aria-hidden="true" size={21} />
                          )}
                        </button>
                      </IconButton>
                    }
                  />
                )}
                {messageActionFailure && (
                  <ErrorAlert
                    code={messageActionFailure.error}
                    values={{ name: messageActionFailure.name }}
                    onDismiss={() => setMessageActionFailure(null)}
                  />
                )}
                {direct.active && !memberConversation && blockFailure && (
                  <ErrorAlert
                    code={blockFailure.error}
                    values={{ name: names.label(direct.active) }}
                    onDismiss={() => setBlockFailure(undefined)}
                  />
                )}

                {!connected && (
                  <Notice role="status">{t("room.reconnecting")}</Notice>
                )}
              </div>

              <div
                data-conversation-target={
                  memberConversationTarget ?? openGuestId ?? undefined
                }
                className="flex min-h-0 flex-1 flex-col"
              >
                {(direct.active || memberConversation) && (
                  <BackToRoomContext.Provider
                    value={canReturnToRoom ? openCurrentRoom : null}
                  >
                    <div className="flex min-h-0 flex-1 flex-col">
                      {direct.active && !memberConversation && (
                        <DirectChat
                          key={direct.active.guestId}
                          draftKey={`composer:private:${direct.active.guestId}`}
                          partner={direct.active}
                          onRemove={(guestId) => {
                            direct.hideChat(guestId);
                            closeConversation();
                          }}
                          onSetMuted={direct.setMuted}
                          onHeaderSetBlocked={(blocked) =>
                            void setBlocked(direct.active!.guestId, blocked)
                          }
                          onReport={() => {
                            if (direct.active)
                              setReporting({ author: direct.active });
                          }}
                          favorite={statusFor(direct.active.guestId).favorite}
                          muted={Boolean(
                            direct.threads.find(
                              (thread) =>
                                thread.guestId === direct.active?.guestId,
                            )?.muted,
                          )}
                          typing={typing}
                          typingBlockedIds={[
                            ...direct.blockedIds,
                            ...direct.blockedByIds,
                          ]}
                          pauseFollowing={pauseFollowing}
                          onHoverChange={changeHover}
                          newMessageCount={newMessageCount}
                          ownGuestIds={ownGuestIds}
                          ownNickname={session.nickname}
                          present={direct.isPresent(direct.active.guestId)}
                          blocked={direct.blockedIds.includes(
                            direct.active.guestId,
                          )}
                          blockedBy={direct.blockedByIds.includes(
                            direct.active.guestId,
                          )}
                          onSend={(text) =>
                            direct.send(direct.active!.guestId, text)
                          }
                          onReact={(messageId, emoji) =>
                            void direct.react(
                              direct.active!.guestId,
                              messageId,
                              emoji,
                            )
                          }
                          onSetBlocked={(blocked) =>
                            direct.setBlocked(direct.active!.guestId, blocked)
                          }
                          onViewReport={
                            statusFor(direct.active.guestId).reported
                              ? () => {
                                  if (direct.active)
                                    setReporting({ author: direct.active });
                                }
                              : undefined
                          }
                          idleDeadline={idleDeadline}
                        />
                      )}

                      {/* Stays in the page, out of sight, while a private chat is open: drawing a long room again is what made coming back slow. After the private chat in the page, so that the keyboard's way to the box finds that one first. */}
                      {memberConversation}
                    </div>
                  </BackToRoomContext.Provider>
                )}
                <div
                  hidden={privateOpen}
                  className="flex min-h-0 flex-1 flex-col"
                >
                  <MessageLog
                    label={roomName}
                    active={direct.active === null && !memberConversation}
                    pauseFollowing={pauseFollowing}
                    onHoverChange={changeHover}
                    onFocus={rows.onFocus}
                    onKeyDownCapture={rows.onKeyDownCapture}
                  >
                    <li key="room-intro">
                      <ConversationIntro
                        avatar={
                          <Avatar
                            kind="room"
                            color="lavender"
                            theme={roomTheme}
                          />
                        }
                        name={introName ?? `${roomCategoryName} · ${roomName}`}
                        description={t("room.intro")}
                      />
                    </li>
                    {messageHistory && messageHistory.older > 0 ? (
                      <li key="history">
                        <HistoryControls
                          direction="older"
                          remaining={messageHistory.older}
                          onLoad={() => {
                            const id = messages[0]?.id;
                            const first =
                              id &&
                              scrollRef.current?.querySelector(
                                `[data-nav-id="${CSS.escape(id)}"]`,
                              );
                            if (id && first)
                              olderPlace.current = {
                                id,
                                top: first.getBoundingClientRect().top,
                              };
                            onLoadOlder?.();
                          }}
                        />
                      </li>
                    ) : (
                      messageHistory?.paged && (
                        <li key="history">
                          <HistoryControls direction="beginning" />
                        </li>
                      )
                    )}
                    {runs(items, runAuthor).map((run) => {
                      const first = run[0];

                      if (first.kind === "announcement") {
                        const announcement = first.announcement;
                        const id = `announcement:${announcement.id}`;
                        return (
                          <li
                            key={id}
                            data-kind="announcement"
                            data-live-message={`${t("announcement.from", { name: announcement.name })}: ${announcement.text}`}
                            {...navStop(id, id === rows.stopId)}
                            className={`rounded-md border border-green-500/50 bg-green-500/10 px-4 py-3 ${NAV_STOP_CLASS}`}
                          >
                            <div className="mb-1 flex items-center gap-2 text-xs text-green-400">
                              <Megaphone
                                aria-hidden="true"
                                className="h-4 w-4 shrink-0"
                              />
                              <span className="font-semibold">
                                {t("announcement.from", {
                                  name: announcement.name,
                                })}
                              </span>
                              <Timestamp
                                sentAt={announcement.sentAt}
                                className="text-neutral-500"
                              />
                            </div>
                            <p className="whitespace-pre-wrap wrap-anywhere font-bold text-green-300">
                              {announcement.text}
                            </p>
                          </li>
                        );
                      }

                      if (first.kind === "event") {
                        return (
                          <StatusRow
                            key={first.event.id}
                            text={
                              ownGuestIds.includes(first.event.guestId)
                                ? t(
                                    first.event.event === "joined"
                                      ? "room.youJoined"
                                      : "room.youLeft",
                                  )
                                : t(`room.${first.event.event}`, {
                                    name: first.event.nickname,
                                  })
                            }
                            sentAt={first.event.sentAt}
                          />
                        );
                      }

                      if (first.kind === "notice") {
                        return (
                          <StatusRow
                            key={first.status.id}
                            text={t(`dm.${first.status.event}`, {
                              name: names.label(first.partner),
                            })}
                            sentAt={first.status.sentAt}
                          />
                        );
                      }

                      if (first.kind === "direct") {
                        const entries = run as DirectItem[];
                        const mine = ownGuestIds.includes(
                          first.message.fromGuestId,
                        );

                        return (
                          <MessageGroup
                            key={first.message.id}
                            guestId={first.partner.guestId}
                            mine={mine}
                            nickname={first.partner.nickname}
                            role={first.partner.role}
                            avatar={first.partner.avatar}
                            picture={first.partner.picture}
                            {...statusFor(first.partner.guestId)}
                            gone={hasLeft(first.partner.guestId)}
                            direct={{
                              label: t(mine ? "dm.to" : "dm.from", {
                                name: names.label(first.partner),
                              }),
                            }}
                            messages={entries.map(({ message }) => ({
                              id: message.id,
                              text: message.text,
                              sentAt: message.sentAt,
                              banned: message.banned,
                              reactions: message.reactions,
                            }))}
                            onSeen={() =>
                              act.current.markRead(first.partner.guestId)
                            }
                            onOpen={() => openConversationStable(first.partner)}
                            nav={{ stopId: stopIn(entries) }}
                            reactions={{
                              ownIds: ownGuestIds,
                              onReact: (messageId, emoji) =>
                                void act.current.react(
                                  first.partner.guestId,
                                  messageId,
                                  emoji,
                                ),
                            }}
                          />
                        );
                      }

                      if (first.message.banned) {
                        return (
                          <li
                            key={first.message.id}
                            data-message-id={first.message.id}
                            {...navStop(
                              first.message.id,
                              first.message.id === rows.stopId,
                            )}
                            className={`-mx-2 rounded-lg px-2 py-1 ${NAV_STOP_CLASS}`}
                          >
                            <span
                              className={
                                first.message.hidden
                                  ? "italic text-neutral-400"
                                  : "font-semibold italic text-red-400"
                              }
                            >
                              {t(
                                first.message.hidden
                                  ? "room.hiddenMessage"
                                  : "room.bannedMessage",
                              )}
                            </span>
                            <Timestamp
                              sentAt={first.message.sentAt}
                              className="ml-2 text-xs text-neutral-500"
                            />
                          </li>
                        );
                      }

                      const entries = run as MessageItem[];
                      const author: Partner = {
                        guestId: first.message.guestId,
                        nickname: first.message.nickname,
                        role: first.message.role ?? "guest",
                        avatar: first.message.avatar ?? PLAIN_AVATAR,
                        ...(first.message.picture
                          ? { picture: first.message.picture }
                          : {}),
                      };
                      const mine = ownGuestIds.includes(author.guestId);

                      return (
                        <MessageGroup
                          key={first.message.id}
                          guestId={author.guestId}
                          mine={mine}
                          nickname={author.nickname}
                          role={author.role}
                          moderatorStyle={first.message.moderatorStyle}
                          avatar={author.avatar}
                          picture={author.picture}
                          {...statusFor(author.guestId)}
                          gone={!mine && hasLeft(author.guestId)}
                          messages={entries.map(({ message }) => ({
                            id: message.id,
                            text: message.text,
                            sentAt: message.sentAt,
                            reactions: message.reactions,
                            mentions: message.mentions,
                            report: message.report,
                            replyTo: message.replyTo,
                          }))}
                          onReply={
                            canWrite
                              ? (message) => {
                                  setReplyId(message.id);
                                  setAnnounce(false);
                                  focusMessageBox();
                                }
                              : undefined
                          }
                          onSeen={
                            !mine &&
                            direct.threads.some(
                              (thread) =>
                                thread.guestId === author.guestId &&
                                thread.unread > 0,
                            )
                              ? () => act.current.markRead(author.guestId)
                              : undefined
                          }
                          onOpen={
                            mine
                              ? undefined
                              : () => openConversationStable(author)
                          }
                          nav={{ stopId: stopIn(entries) }}
                          reactions={{
                            ownIds: ownGuestIds,
                            onReact: (messageId, emoji) =>
                              act.current.onReact(messageId, emoji),
                          }}
                          onReport={
                            mine || author.role === "moderator"
                              ? undefined
                              : (message) =>
                                  setReporting({
                                    author,
                                    message,
                                  })
                          }
                        />
                      );
                    })}
                    {items.every((item) => item.kind === "event") && (
                      <li className="text-neutral-500">{t("room.empty")}</li>
                    )}
                  </MessageLog>

                  <ComposerBar
                    composer={composer}
                    id="message"
                    typing={{
                      update: typing.update,
                      enabled: !direct.active && !announce,
                    }}
                    label={
                      announce
                        ? t("announcement.label")
                        : t("room.messageLabel")
                    }
                    placeholder={
                      announce
                        ? t("announcement.placeholder")
                        : t("room.messagePlaceholder")
                    }
                    disabled={!canWrite}
                    onSubmit={handleSubmit}
                    idleDeadline={idleDeadline}
                    mentionable={recipients.filter(
                      (person) =>
                        members.some(
                          (member) => member.guestId === person.guestId,
                        ) && !direct.blockedIds.includes(person.guestId),
                    )}
                    alert={
                      <ErrorAlert
                        code={
                          announceFailure
                            ? announceWaiting
                              ? "announce_wait"
                              : announceFailure.error
                            : error === "rate_limited" && retryAfterSeconds
                              ? "rate_limited_wait"
                              : error
                        }
                        values={{
                          seconds: announceFailure
                            ? announceFailure.retryAfterSeconds
                            : retryAfterSeconds,
                        }}
                        onDismiss={() => {
                          setAnnounceFailure(undefined);
                          onClearError();
                        }}
                      />
                    }
                    announce={
                      isModerator
                        ? { active: announce, onChange: chooseSendMode }
                        : undefined
                    }
                    above={
                      <>
                        {replyTarget && !announce && (
                          <div className="flex min-w-0 items-start gap-2">
                            <div className="min-w-0 flex-1">
                              <QuotedMessage quote={replyTarget} />
                            </div>
                            <IconButton>
                              <button
                                type="button"
                                aria-label={t("room.cancelReply")}
                                title={t("room.cancelReply")}
                                onClick={() => {
                                  setReplyId(null);
                                  focusMessageBox();
                                }}
                              >
                                <X aria-hidden="true" size={18} />
                              </button>
                            </IconButton>
                          </div>
                        )}
                        <div className="flex min-h-8 min-w-0 items-center gap-2">
                          <div className="min-w-0 flex-1">
                            <TypingIndicator
                              writers={connected ? typing.writers : []}
                              roomSlug={roomSlug}
                              blockedIds={[
                                ...direct.blockedIds,
                                ...direct.blockedByIds,
                              ]}
                            />
                          </div>
                          {!privateOpen && newMessageCount > 0 && (
                            <p
                              role="status"
                              className="shrink-0 text-sm text-neutral-400"
                            >
                              {t("room.newMessages", {
                                count: newMessageCount,
                              })}
                            </p>
                          )}
                        </div>
                      </>
                    }
                  />
                </div>
              </div>
            </motion.div>
          </>

          <AnimatePresence
            initial={false}
            custom={{ animate: !roomEntryInProgress.current }}
          >
            {mainViewOpen && (
              <MainView
                key={mainViewCycle.generation}
                mobilePanelOpen={mobilePanelOpen}
                animateOnMount={hasMounted.current}
              >
                <ViewTransition
                  viewKey={
                    scenarioRoom
                      ? `scenario:${scenarioRoom.slug}`
                      : (openSitePage ?? "rooms")
                  }
                  depth={openSitePage || scenarioRoom ? 1 : 0}
                  mode="sync"
                  resetScroll={false}
                >
                  {scenarioRoom ? (
                    <section
                      aria-label={scenarioRoom.name}
                      className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-surface-raised min-[701px]:mx-2.5 min-[701px]:mb-2.5 min-[701px]:rounded-event"
                    >
                      <ConversationHeader
                        title={t("admin.members.scenarioRoomCategory")}
                        roomTitle={scenarioRoom.name}
                        roomTheme={scenarioRoom.theme}
                        favorite={false}
                        muted={false}
                        blocked={false}
                        reported={false}
                        searching={false}
                        backToRoom={false}
                        avatar={
                          <Avatar
                            kind="room"
                            color="lavender"
                            theme={scenarioRoom.theme}
                            small
                          />
                        }
                        search={null}
                        actions={null}
                      />
                      <ScrollArea className="min-h-0 flex-1">
                        <ol
                          aria-label={scenarioRoom.name}
                          className="space-y-3 p-4"
                        >
                          {scenarioRoom.scenarioMessages?.map((text, index) => (
                            <li key={index}>
                              <p className="inline-block rounded-lg bg-surface-hover px-4 py-2">
                                {text}
                              </p>
                            </li>
                          ))}
                        </ol>
                      </ScrollArea>
                    </section>
                  ) : openSitePage ? (
                    sitePage(openSitePage, setMainView)
                  ) : (
                    roomsOverview?.(
                      () => {
                        if (
                          root.current?.querySelector(
                            '[data-main-view]:not([aria-hidden="true"]) [aria-label="Explore rooms"]',
                          )
                        )
                          setMainView(null);
                      },
                      setMainView,
                      enterRoom,
                    )
                  )}
                </ViewTransition>
              </MainView>
            )}
          </AnimatePresence>
          <aside
            ref={membersPanel}
            id={`room-members-${roomSlug}`}
            aria-label={t("room.people")}
            aria-hidden={!membersVisible}
            inert={!membersVisible}
            style={{
              transform: membersVisible ? "translateX(0)" : "translateX(100%)",
            }}
            className={`panel fixed inset-x-0 bottom-0 top-(--header-height) z-25 bg-surface-base min-[701px]:absolute min-[701px]:inset-x-auto min-[701px]:right-0 min-[701px]:top-0 min-[701px]:-mt-4 min-[701px]:h-[calc(100dvh-var(--header-height))] min-[701px]:w-(--room-sidebar-width) ${membersVisible ? "" : "chat-mobile:hidden"}`}
          >
            {membersContentVisible &&
              peoplePanel(() => setMembersOpen(false), "members")}
          </aside>
          {present && sidebarToggleTarget && (
            <>
              {createPortal(
                <HeaderControl>
                  <SidebarToggle
                    open={mobilePanelOpen}
                    unread={unreadCount}
                    aria-controls={`mobile-room-sidebar-${roomSlug}`}
                    onClick={() =>
                      mobilePanelOpen
                        ? setMobilePanelOpen(false)
                        : showMobileChats()
                    }
                    onPointerDown={() => setKeyboardPanel(false)}
                    onKeyDownCapture={(event) => {
                      if (event.key === "Enter" || event.key === " ")
                        setKeyboardPanel(true);
                      if (event.key === "Escape" && mobilePanelOpen) {
                        event.preventDefault();
                        setMobilePanelOpen(false);
                      }
                    }}
                    className="relative shrink-0 focus-visible:outline-2 focus-visible:outline-indigo-400"
                  />
                </HeaderControl>,
                sidebarToggleTarget,
              )}
              <aside
                ref={mobilePanel}
                id={`mobile-room-sidebar-${roomSlug}`}
                aria-label={t("room.chats")}
                aria-hidden={!mobilePanelOpen}
                inert={!mobilePanelOpen}
                onKeyDown={(event) => {
                  if (
                    event.key === "Escape" &&
                    !event.defaultPrevented &&
                    !(event.target as HTMLElement).closest(
                      '[role="menu"], [role="dialog"]',
                    )
                  ) {
                    event.preventDefault();
                    setMobilePanelOpen(false);
                    sidebarToggleTarget
                      .querySelector<HTMLButtonElement>("button")
                      ?.focus();
                  }
                }}
                className={`panel fixed inset-x-0 top-(--header-height) z-25 h-[calc(100dvh-var(--header-height))] bg-surface-base min-[701px]:hidden ${mobilePanelOpen ? "" : "hidden"}`}
              >
                {peoplePanel(() => setMobilePanelOpen(false))}
              </aside>
            </>
          )}
        </section>
        {reporting && (
          <PersonReportDialog
            key={reporting.author.guestId}
            name={reporting.author.nickname}
            simulated={Boolean(
              memberFeatures?.simulation?.isMember(reporting.author.guestId),
            )}
            reports={personReports.filter(
              (report) =>
                (memberFeatures?.simulation?.personFor(report.target)
                  ?.guestId ?? report.target) === reporting.author.guestId,
            )}
            candidates={[
              ...messages
                .filter(
                  (message) =>
                    !message.banned &&
                    message.guestId === reporting.author.guestId,
                )
                .map((message) => ({
                  kind: "room" as const,
                  roomSlug: message.roomSlug,
                  key: message.id,
                  text: message.text,
                  sentAt: message.sentAt,
                })),
              ...(reporting.message
                ? [
                    {
                      kind: "room" as const,
                      roomSlug,
                      key: reporting.message.id,
                      text: reporting.message.text,
                      sentAt: reporting.message.sentAt,
                    },
                  ]
                : []),
            ]}
            selected={
              reporting.message
                ? { kind: "room", roomSlug, key: reporting.message.id }
                : undefined
            }
            onClose={() => setReporting(null)}
            onWithdraw={async () => {
              const target =
                personReports.find(
                  (report) =>
                    (memberFeatures?.simulation?.personFor(report.target)
                      ?.guestId ?? report.target) === reporting.author.guestId,
                )?.target ??
                memberFeatures?.simulation?.targetFor(
                  reporting.author.guestId,
                ) ??
                reporting.author.guestId;
              const request =
                memberFeatures &&
                (!memberFeatures.simulation ||
                  memberFeatures.simulation.isMember(reporting.author.guestId))
                  ? memberFeatures.request
                  : staffReportRequest;
              if (!request) throw new Error("unavailable");
              const result = await request({
                action: "withdraw-person-report",
                target,
                roomSlugs: [roomSlug],
              });
              if (result.kind !== "ok") throw new Error("unavailable");
              if (direct.blockedIds.includes(reporting.author.guestId)) {
                const unblocked = await direct.setBlocked(
                  reporting.author.guestId,
                  false,
                );
                if (!unblocked.ok) throw new Error(unblocked.error);
              }
              onReportWithdrawn?.(reporting.author.guestId);
              onRoomInteraction?.();
              setPersonReportRevision((value) => value + 1);
            }}
            onSubmit={async (reason, note, references, key) => {
              try {
                const author = reporting.author;
                const simulatedTarget = memberFeatures?.simulation?.targetFor(
                  author.guestId,
                );
                const request =
                  memberFeatures &&
                  (!memberFeatures.simulation || simulatedTarget)
                    ? memberFeatures.request
                    : staffReportRequest;
                if (!request) throw new Error("unavailable");
                if (
                  memberFeatures &&
                  (simulatedTarget ||
                    memberFeatures.canOpenProfile(author.guestId))
                ) {
                  const blocked = await memberFeatures.request({
                    action: "block",
                    target: simulatedTarget ?? author.guestId,
                  });
                  if (blocked.kind !== "ok") throw new Error("unavailable");
                } else {
                  const blocked = await direct.setBlocked(
                    author.guestId,
                    true,
                    author,
                  );
                  if (!blocked.ok) return blocked;
                }
                const first = references[0];
                if (first) {
                  const result = await onReport(
                    first.key,
                    reason,
                    note,
                    references.map((message) => message.key),
                    key,
                  );
                  if (!result.ok) return result;
                }
                const result = await request({
                  action: "report-person",
                  target: simulatedTarget ?? author.guestId,
                  key,
                  reason,
                  ...(note ? { note } : {}),
                  ...(references.length ? { messages: references } : {}),
                });
                if (result.kind !== "ok") throw new Error("unavailable");
                onRoomInteraction?.();
                setPersonReportRevision((value) => value + 1);
                setReporting(null);
                return { ok: true };
              } catch (error) {
                return {
                  ok: false,
                  error: error instanceof Error ? error.message : "unavailable",
                };
              }
            }}
          />
        )}
      </MentionsProvider>
    </IdentityActionsProvider>
  );
}
