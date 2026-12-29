import {
  lazy,
  startTransition,
  Suspense,
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { LoaderCircle, LogIn } from "lucide-react";
import { toast } from "sonner";
import { useTranslation } from "react-i18next";
import { SIDEBAR_UNREAD_EXACT_LIMIT } from "../../../shared/memberProtocol.mjs";
import {
  Link,
  useLocation,
  useNavigate,
  useNavigationType,
} from "react-router";

import {
  BrandMark,
  SiteHeaderBrand,
} from "../components/layout/SiteHeader/SiteHeader";
import { HeaderControl } from "../components/layout/HeaderControl/HeaderControl";
import { RoomsOverview } from "../components/rooms/RoomsOverview/RoomsOverview";
import { RoomsHero } from "../components/rooms/RoomsHero/RoomsHero";
import {
  AccountError,
  deleteAccount,
  fetchAccount,
  localizeRoom,
  SignInError,
  signInModerator,
  signInPassword,
  updateAccountProfile,
  type Room,
  type AccountSession,
  type PasswordClaim,
  type PersistentSession,
} from "./api";
import {
  accountOf,
  clearAccount,
  loadAccount,
  saveAccount,
  type Account,
} from "./account";
import { PLAIN_AVATAR, type Avatar } from "./chat/avatar";
import type { CreateLobbySocket, CreateSocket } from "./chat/socket";
import type { ActionResult, ChatMessage } from "./chat/types";
import {
  createMemberSimulation,
  type MemberSimulation,
} from "./memberSimulation";
import { useChat } from "./chat/useChat";
import {
  beginPersistentSession,
  endPersistentLogin,
  forgetPersistentSession,
  hasPersistentSession,
  renewPersistentLogin,
} from "./persistentSession";
import { AboutPage } from "./components/pages/AboutPage/AboutPage";
import { createTabCoordinator, type TabCoordinator } from "./activeTab";
import { CreateAccountForm } from "./components/auth/AccountSection/AccountSection";
import { AnnouncementBanner } from "./components/notifications/AnnouncementBanner/AnnouncementBanner";
import { Button } from "./components/ui/Button/Button";
import { ErrorAlert } from "./components/ui/ErrorAlert/ErrorAlert";
import { legalDocOf, LegalPage } from "./components/pages/LegalPage/LegalPage";
import {
  heroIcons,
  Lobby,
  RoomDirectory,
  useRooms,
} from "./components/rooms/Lobby/Lobby";
import { MainMenu } from "./components/ui/MainMenu/MainMenu";
import { NicknameDialog } from "./components/auth/NicknameDialog/NicknameDialog";
import { SettingsDialog } from "./components/ui/SettingsDialog/SettingsDialog";
import { useSettingsErrorToast } from "./useSettingsErrorToast";
import {
  ModeratorDialog,
  ModeratorForm,
} from "./components/moderation/ModeratorDialog/ModeratorDialog";
import { PageFrame } from "./components/layout/PageFrame/PageFrame";
import { SignedInShell } from "./components/layout/SignedInShell/SignedInShell";
import {
  ProfileDialog,
  type ProfileSubject,
} from "./components/people/ProfileDialog/ProfileDialog";
import { RoomSitePage } from "./components/pages/RoomSitePage/RoomSitePage";
import { MemberFeaturesProvider } from "./components/people/MemberFeatures/MemberFeatures";
import { SidebarToggle } from "./components/rooms/SidebarToggle/SidebarToggle";
import type { SidebarRoom } from "./components/rooms/RoomPanel/RoomPanel";
import { isTestingRoom, roomTheme } from "./roomThemes";
import { QueueDialog } from "./components/ui/QueueDialog/QueueDialog";
import { IdentityProvider } from "./components/people/Identity/Identity";
import { createIdentityDirectory } from "./identity";
import { TabNotice } from "./components/layout/TabNotice/TabNotice";
import { ViewTransition } from "./components/layout/ViewTransition/ViewTransition";
import {
  LOBBY_PATH,
  overviewRoomSlug,
  pageFromPath,
  roomPath,
  slugFromPath,
} from "./place";
import { useLegal } from "./legal/useLegal";
import { loadShowMovements, saveShowMovements } from "./preferences";
import { useNotificationPreferences } from "./useNotificationPreferences";
import { useMessageRetention } from "./useMessageRetention";
import { useRoomHistory } from "./useRoomHistory";
import { useRoomReadCursors } from "./useRoomReadCursors";
import { useRoomUnread } from "./useRoomUnread";
import {
  NOTIFICATION_KINDS,
  notificationChannel,
} from "../../../shared/notificationPreferences.mjs";
import { prepareNotificationSound } from "./notificationSound";
import { useSidebarPreference } from "./useSidebarPreference";
import type { ProfileChanges } from "./profile";
import {
  clearSession,
  loadDirect,
  loadModerator,
  loadSession,
  onSignedOutElsewhere,
  rememberConnection,
  rememberProfile,
  renewSavedSessionToken,
  saveDirect,
  saveModerator,
  saveSession,
  type SavedSession,
} from "./session";
import { useKept } from "./useKept";
import { dropHeldScroll } from "./scrollHold";
import { usePageTitle } from "./usePageTitle";
import { ReloadUiContext, useReloadUi, type ReloadDialog } from "./reloadUi";

const AdminMenu = lazy(() =>
  import("./components/admin/AdminMenu/AdminMenu").then((module) => ({
    default: module.AdminMenu,
  })),
);

const ChatRoom = lazy(() =>
  import("./components/chat/ChatRoom/ChatRoom").then((module) => ({
    default: module.ChatRoom,
  })),
);

// The server's answer when somebody else in the room already has the guest's nickname.
const NAME_TAKEN = "nickname_taken";
const subscribeNoSimulation = () => () => {};
const emptySimulationSnapshot = () => 0;

export function App({
  createSocket,
  createLobbySocket,
  reconnectDelaysMs,
  tabs: tabsOverride,
}: {
  createSocket?: CreateSocket;
  createLobbySocket?: CreateLobbySocket;
  reconnectDelaysMs?: number[];
  // How the tabs of the browser agree that one of them is in a room; the browser's own channel unless told otherwise.
  tabs?: TabCoordinator;
}) {
  const { t, i18n } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const navigationType = useNavigationType();
  const mutedRooms = useRef<string[]>([]);
  const chat = useChat(createSocket, {
    reconnectDelaysMs,
    isRoomMuted: (slug) => mutedRooms.current.includes(slug),
  });
  const identities = useMemo(
    () =>
      createIdentityDirectory([
        ...chat.members.map((member) => ({ ...member, present: true })),
        ...chat.direct.threads,
        ...chat.messages.flatMap((message) =>
          (message.mentions ?? []).map((person) => ({
            ...person,
            present: false,
          })),
        ),
        ...chat.messages.map((message) => ({ ...message, present: false })),
        ...chat.direct.threads.flatMap((thread) =>
          thread.entries.flatMap((entry) =>
            "fromGuestId" in entry
              ? [
                  { guestId: entry.fromGuestId, nickname: entry.fromNickname },
                  { guestId: entry.toGuestId, nickname: entry.toNickname },
                ]
              : [],
          ),
        ),
        ...(chat.session ? [chat.session] : []),
      ]),
    [chat.members, chat.messages, chat.direct.threads, chat.session],
  );
  const { state: roomsState, retry } = useRooms(
    !chat.roomSlug ||
      new URLSearchParams(location.search).get("view") === "rooms" ||
      new URLSearchParams(location.search).get("menu") === "rooms",
    createLobbySocket,
  );
  const { state: legalState, retry: retryLegal } = useLegal();
  // The version of the terms the guest has to have accepted; null while the chat-server has not said.
  const termsVersion =
    legalState.status === "ready" ? legalState.legal.version : null;
  const [pendingRoom, setPendingRoomState] = useState<Room | null>(null);
  function setPendingRoom(room: Room | null) {
    setPendingRoomState(room);
    if (room) reloadUi.setDialog("join", room.slug);
    else if (reloadUi.dialog === "join") reloadUi.setDialog(null);
  }
  const clearPendingRoom = useEffectEvent(() => setPendingRoom(null));
  // Whether it is known who this tab is: not while the saved guest is being brought back, so that the header does not
  // show no profile for a moment to somebody who has one. A page that starts in a room shows nothing of the lobby until then.
  const [settled, setSettledState] = useState(
    () =>
      slugFromPath(location.pathname) === null &&
      !overviewRoomSlug(location.pathname, location.state) &&
      !loadSession(),
  );
  const setSettled = (value: boolean) =>
    startTransition(() => setSettledState(value));
  const reloadUi = useReloadUi(settled);
  const startedInRoom = useRef(
    slugFromPath(location.pathname) !== null ||
      overviewRoomSlug(location.pathname, location.state) !== null,
  );
  const roomHomeAction = useRef<(() => void) | null>(null);
  const roomChatAction = useRef<(() => void) | null>(null);
  const roomConversationOpen = useRef<(() => void) | null>(null);
  // The room last tried, and whether the numbers have shown it full since it turned out to be.
  const attemptedRoom = useRef<string | null>(null);
  const signInRoom = useRef<Room | null>(null);
  const sawFull = useRef(false);
  // The room the dialog asks for a nickname for stays for it to fade out.
  const shownRoom = useKept(pendingRoom);
  const [tabs] = useState(() => tabsOverride ?? createTabCoordinator());
  // The room that was to be entered, or was left, because another tab is in one; the notice about it stays to fade out.
  const [elsewhere, setElsewhere] = useState<{ slug: string | null } | null>(
    null,
  );
  const shownElsewhere = useKept(elsewhere);
  const profileAfterTakeover = useRef(false);
  const [deferredSession, setDeferredSession] = useState<SavedSession | null>(
    null,
  );
  const [signInError, setSignInError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const moderatorOpen = reloadUi.dialog === "signin";
  const profileOpen =
    reloadUi.dialog === "profile" || reloadUi.dialog === "profile-edit";
  const accountOpen = profileOpen;
  const accountSettingsOpen = reloadUi.dialog === "account-settings";
  const createAccountOpen = reloadUi.dialog === "create-account";
  const dialogSetter = (dialog: ReloadDialog) => (open: boolean) => {
    if (open) reloadUi.setDialog(dialog);
    else if (
      reloadUi.dialog === dialog ||
      (dialog === "profile" && reloadUi.dialog === "profile-edit")
    )
      reloadUi.setDialog(null);
  };
  const setModeratorOpen = dialogSetter("signin");
  const setProfileOpen = dialogSetter("profile");
  const setAccountOpen = setProfileOpen;
  const setAccountSettingsOpen = dialogSetter("account-settings");
  const setCreateAccountOpen = dialogSetter("create-account");
  // Who is signed in with a provider, kept in this browser; null for a guest.
  const [account, setAccount] = useState<Account | null>(loadAccount);
  const [authReady, setAuthReady] = useState(false);
  const [authRevision, setAuthRevision] = useState(0);
  const [signingOut, setSigningOut] = useState(false);
  const applyPersistentSession = useRef<(session: PersistentSession) => void>(
    () => {},
  );
  applyPersistentSession.current = (session) => {
    const token =
      session.kind === "member" ? session.session.token : session.token;
    if (session.kind === "member") {
      const renewed = accountOf(session.session);
      saveAccount(renewed);
      setAccount(renewed);
    } else {
      saveModerator({ nickname: session.name, token });
      setAccount(null);
    }
    renewSavedSessionToken(token);
    setDeferredSession((saved) => (saved?.token ? { ...saved, token } : saved));
    chat.setAuthToken(token);
  };
  const deferredModerator =
    deferredSession?.token && deferredSession.token === loadModerator()?.token
      ? deferredSession
      : null;
  const [showMovements, setShowMovements] = useState(loadShowMovements);
  const soundToken =
    account?.token ??
    (chat.session?.role === "guest" ? undefined : loadSession()?.token);
  const soundPreferences = useNotificationPreferences(soundToken);
  const messageRetention = useMessageRetention(soundToken);
  const {
    open: preferredSidebarOpen,
    desktopOpen,
    change: setSidebarOpen,
    mobile: mobileSidebar,
    status: sidebarStatus,
  } = useSidebarPreference(soundToken, reloadUi.sidebarClosed);
  const [membersRoom, setMembersRoom] = useState<string | null>(null);
  const [activeRoomView, setActiveRoomView] = useState<string | null>(null);
  const [visibleMembersRoom, setVisibleMembersRoom] = useState<string | null>(
    null,
  );
  const [tabletSidebar, setTabletSidebar] = useState(
    () =>
      typeof matchMedia === "function" &&
      matchMedia("(min-width: 701px) and (max-width: 950px)").matches,
  );
  useEffect(() => {
    if (typeof matchMedia !== "function") return;
    const media = matchMedia("(min-width: 701px) and (max-width: 950px)");
    const update = (event: MediaQueryListEvent) =>
      setTabletSidebar(event.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  const autoHideSidebar =
    tabletSidebar && !!chat.roomSlug && visibleMembersRoom === chat.roomSlug;
  const sidebarOpen = preferredSidebarOpen && !autoHideSidebar;
  const syncSidebarAddress = useEffectEvent((open: boolean) =>
    reloadUi.setSidebarClosed(!open),
  );
  useEffect(() => {
    if (settled && sidebarStatus !== "loading") syncSidebarAddress(desktopOpen);
  }, [settled, sidebarStatus, desktopOpen]);
  const [sidebarToggleTarget, setSidebarToggleTarget] =
    useState<HTMLSpanElement | null>(null);
  const [focusSidebar, setFocusSidebar] = useState(false);
  const notificationSound = soundPreferences.value;
  const soundEnabled = NOTIFICATION_KINDS.some(
    (kind) => notificationChannel(notificationSound, kind).enabled,
  );
  const settingsOpen =
    reloadUi.dialog === "settings" || reloadUi.dialog === "sound";
  const setSettingsOpen = dialogSetter("settings");
  useSettingsErrorToast(soundPreferences, settingsOpen);

  useEffect(() => {
    if (!settled) return;
    const hasProfile = Boolean(chat.session || account);
    const unavailable =
      ((reloadUi.dialog === "profile" ||
        reloadUi.dialog === "profile-edit" ||
        reloadUi.dialog === "account-settings") &&
        !hasProfile) ||
      (reloadUi.dialog === "account-settings" &&
        chat.session?.role === "guest") ||
      (reloadUi.dialog === "create-account" && chat.session?.role !== "guest");
    if (unavailable) reloadUi.setDialog(null);
    if (
      ((reloadUi.menu === "rooms" ||
        reloadUi.menu === "search" ||
        reloadUi.menu === "attachments" ||
        reloadUi.menu === "people") &&
        !chat.roomSlug) ||
      (reloadUi.menu === "search" && chat.direct.active) ||
      (reloadUi.menu === "people" && chat.direct.active)
    )
      reloadUi.setMenu(null);
    if (reloadUi.adminTools && !chat.session?.admin)
      reloadUi.setAdminTools(false);
  }, [
    settled,
    chat.session,
    chat.roomSlug,
    chat.direct.active,
    account,
    reloadUi,
  ]);

  useEffect(() => {
    if (!soundEnabled) return;
    const unlock = () => {
      void prepareNotificationSound();
    };
    window.addEventListener("pointerdown", unlock, true);
    window.addEventListener("keydown", unlock, true);
    return () => {
      window.removeEventListener("pointerdown", unlock, true);
      window.removeEventListener("keydown", unlock, true);
    };
  }, [soundEnabled]);

  function changeShowMovements(show: boolean) {
    setShowMovements(show);
    saveShowMovements(show);
  }

  const rooms = roomsState.status === "ready" ? roomsState.rooms : [];
  const lastRoomMessage = chat.messages
    .filter(
      (message) =>
        message.roomSlug === chat.roomSlug &&
        chat.ownGuestIds.includes(message.guestId) &&
        !message.banned,
    )
    .map((message) => message.sentAt)
    .sort()
    .at(-1);
  const roomHistory = useRoomHistory(chat.roomSlug, lastRoomMessage);
  const visitedSlugs = useMemo(
    () => roomHistory.rooms.map((room) => room.slug),
    [roomHistory.rooms],
  );
  const roomReads = useRoomReadCursors(
    chat.session?.guestId ?? null,
    visitedSlugs,
  );
  mutedRooms.current = roomHistory.muted;
  // The server supplies rooms only an admin can enter.
  const adminRooms = (chat.session?.adminRooms ?? []).map((room) => ({
    ...room,
    name: isTestingRoom(room.slug) ? t("admin.testingRoom") : room.name,
    memberCount: chat.adminCounts[room.slug] ?? 0,
  }));
  const knownRooms = [...rooms, ...adminRooms];
  const roomUnread = useRoomUnread(
    chat.session?.guestId ?? null,
    chat.status === "connected",
    visitedSlugs.filter((slug) =>
      knownRooms.some((room) => room.slug === slug),
    ),
    roomReads.cursors,
    chat.requestRoomActivity,
    chat.roomCheckpoint,
  );
  const lastVisibleRoomMessage = chat.messages
    .filter(
      (message) =>
        message.roomSlug === chat.roomSlug &&
        !message.banned &&
        !chat.direct.blockedIds.includes(message.guestId),
    )
    .map((message) => message.sentAt)
    .sort()
    .at(-1);
  const { recordActivity } = roomHistory;
  const { activity: roomActivity } = roomUnread;
  useEffect(() => {
    recordActivity({
      ...roomActivity,
      ...(chat.roomSlug && lastVisibleRoomMessage
        ? { [chat.roomSlug]: lastVisibleRoomMessage }
        : {}),
    });
  }, [
    recordActivity,
    roomActivity,
    chat.roomSlug,
    lastVisibleRoomMessage,
    roomHistory.rooms,
  ]);
  const { resumeRoom } = roomUnread;
  const { markObserved } = roomReads;
  const markRoomObserved = useCallback(
    (
      checkpoint: { roomSlug: string; cursor: string | null },
      messages: readonly ChatMessage[],
    ) => {
      resumeRoom(checkpoint.roomSlug);
      markObserved(checkpoint, messages);
    },
    [markObserved, resumeRoom],
  );
  // What the admin's tools work on: the test room they are in, and otherwise the first.
  const testRoom =
    adminRooms.find((room) => room.slug === chat.roomSlug) ??
    adminRooms[0] ??
    null;
  const testLab = chat.session?.admin
    ? adminRooms.find((room) => isTestingRoom(room.slug))
    : undefined;
  const currentRoom = knownRooms.find((room) => room.slug === chat.roomSlug);
  const sidebarRoomName = (room: Room) => {
    const category =
      roomTheme(room.slug).group === "admin"
        ? "admin"
        : (room.category ?? "casual");
    const name = isTestingRoom(room.slug)
      ? t("admin.testingRoom")
      : localizeRoom(room, i18n.resolvedLanguage).name;
    return `${t(`lobby.categories.${category}.title`)} · ${name}`;
  };
  const inRoom = Boolean(chat.roomSlug && chat.session);
  const signedInShell =
    !inRoom && Boolean(account || chat.session || deferredModerator);
  const chatLayout = inRoom || signedInShell;
  const requestedRoom = knownRooms.find(
    (candidate) => candidate.slug === reloadUi.room,
  );
  useEffect(() => {
    if (reloadUi.dialog !== "join") {
      if (pendingRoom) setPendingRoomState(null);
      return;
    }
    if (!settled || roomsState.status !== "ready") return;
    const room = requestedRoom;
    if (!room) reloadUi.setDialog(null);
    else if (pendingRoom?.slug !== room.slug) setPendingRoomState(room);
  }, [reloadUi, settled, roomsState.status, requestedRoom, pendingRoom]);
  // What is shown when not in a room: one of the site's pages, or the lobby.
  const page = pageFromPath(location.pathname);
  const unreadCount = chat.direct.threads.reduce(
    (sum, thread) =>
      Math.min(SIDEBAR_UNREAD_EXACT_LIMIT + 1, sum + thread.unread),
    0,
  );
  // The tab says the room while in one, the page on one of those, and the site alone in the lobby; private messages
  // not yet seen are counted in front.
  usePageTitle(
    inRoom &&
      overviewRoomSlug(location.pathname, location.state) !== chat.roomSlug
      ? currentRoom && isTestingRoom(currentRoom.slug)
        ? sidebarRoomName(currentRoom)
        : (currentRoom?.name ?? chat.roomSlug ?? undefined)
      : page === "about"
        ? t("about.title")
        : page
          ? (legalDocOf(legalState, i18n.resolvedLanguage, page)?.title ??
            t(`legal.${page}`))
          : undefined,
    unreadCount,
  );

  const resumeDetails = () => {
    const resume = chat.resume();
    return resume ? { resume } : {};
  };

  // Whether another tab of the browser is in a room, which this tab may not enter then; the notice says so and offers
  // to take over. The address goes back to the lobby when it named the room.
  async function otherTabHasRoom(slug: string): Promise<boolean> {
    if (!(await tabs.otherInRoom())) return false;

    setElsewhere({ slug });
    if (slugFromPath(location.pathname))
      navigate(LOBBY_PATH, { replace: true });

    return true;
  }

  async function handleSelect(
    room: Room,
    commit?: (update: () => void) => void,
  ) {
    if (await otherTabHasRoom(room.slug)) return;

    await enterRoom(room, commit);
  }

  // This tab becomes the one that is in a room; the other is told to leave its own.
  async function takeOverRoom() {
    const slug = elsewhere?.slug;

    setElsewhere(null);
    tabs.claim();

    if (deferredSession) {
      const saved = deferredSession;
      const connected = await reconnect(saved);
      setDeferredSession(null);
      if (!connected) {
        profileAfterTakeover.current = false;
        if (slug) {
          const room = knownRooms.find((candidate) => candidate.slug === slug);
          if (room) setPendingRoom(room);
        }
        return;
      }
      if (slug) {
        const joined = await chat.joinRoom(slug);
        const room = knownRooms.find((candidate) => candidate.slug === slug);
        if (!joined.ok && joined.error === NAME_TAKEN && room)
          setPendingRoom(room);
      }
      if (profileAfterTakeover.current) {
        profileAfterTakeover.current = false;
        setProfileOpen(true);
      }
      return;
    }

    const room = knownRooms.find((candidate) => candidate.slug === slug);
    if (room) await enterRoom(room);
  }

  async function enterRoom(room: Room, commit?: (update: () => void) => void) {
    chat.clearError();
    attemptedRoom.current = room.slug;

    if (chat.status === "connected") {
      const joined = await chat.joinRoom(room.slug, commit);

      // Somebody in that room has the guest's name: they are asked for another.
      if (!joined.ok && joined.error === NAME_TAKEN) setPendingRoom(room);
    } else if (deferredSession) {
      const saved = deferredSession;
      const connected = await reconnect(saved);
      setDeferredSession(null);
      if (connected) {
        const joined = await chat.joinRoom(room.slug);
        if (!joined.ok && joined.error === NAME_TAKEN) setPendingRoom(room);
      } else setPendingRoom(room);
    } else if (account) {
      await joinAsMember(room, account);
    } else {
      setPendingRoom(room);
    }
  }

  // Somebody signed in has no name to ask for: the account says who they are.
  async function joinAsMember(room: Room, member: Account) {
    let token = member.token;
    if (!(await chat.connect(member.nickname, { token }))) {
      const recovery = await recoverExpiredToken(token);
      if (recovery.forgotten) setPendingRoom(room);
      if (!recovery.token) return;
      token = recovery.token;
      if (!(await chat.connect(member.nickname, { token }))) return;
    }

    saveSession({
      nickname: member.nickname,
      token,
      guestIds: chat.guestIds(),
      ...resumeDetails(),
    });
    await chat.joinRoom(room.slug);
  }

  async function recoverExpiredToken(
    token: string,
  ): Promise<{ token?: string; forgotten: boolean }> {
    try {
      await fetchAccount(token);
    } catch (cause) {
      if (cause instanceof AccountError && cause.code === "invalid_token") {
        if (hasPersistentSession()) {
          try {
            const session = await renewPersistentLogin();
            applyPersistentSession.current(session);
            return {
              token:
                session.kind === "member"
                  ? session.session.token
                  : session.token,
              forgotten: false,
            };
          } catch (error) {
            if (
              error instanceof AccountError &&
              error.code === "invalid_token"
            ) {
              clearLocalSession();
              return { forgotten: true };
            }
            console.error("Unable to renew the persistent session.", error);
            toast.error(t("errors.connection"), { id: "persistent-session" });
            return { forgotten: false };
          }
        }
        clearAccount();
        setAccount(null);
        return { forgotten: true };
      }
    }

    return { forgotten: false };
  }

  // Brings back the connection of the guest (or account) this tab already was, from what was saved when they joined.
  // What was saved no longer works when it fails, so it is not tried again.
  async function reconnect(saved: SavedSession): Promise<boolean> {
    const direct = loadDirect();
    const options = {
      avatar: saved.avatar,
      picture: saved.picture,
      age: saved.age,
      birthDate: saved.birthDate,
      previousGuestIds: saved.guestIds,
      resume: saved.resume,
      threads: direct.threads,
      blockedIds: direct.blockedIds,
      blockedPeople: direct.blockedPeople,
      openGuestId: direct.openGuestId,
    };
    let token = saved.token;
    let connected = await chat.connect(saved.nickname, { ...options, token });

    if (!connected && token) {
      const recovery = await recoverExpiredToken(token);
      if (recovery.token) {
        token = recovery.token;
        connected = await chat.connect(saved.nickname, { ...options, token });
      }
    }

    if (!connected) {
      if (!token || !hasPersistentSession()) {
        clearSession();
        setDeferredSession(null);
      }
      return false;
    }

    saveSession({
      ...saved,
      token,
      guestIds: chat.guestIds(),
      ...resumeDetails(),
    });
    return true;
  }

  function clearLocalSession() {
    forgetPersistentSession();
    dropHeldScroll();
    clearAccount();
    setAccount(null);
    clearSession();
    setDeferredSession(null);
    setElsewhere(null);
    profileAfterTakeover.current = false;
    setProfileOpen(false);
    setAccountOpen(false);
    setAccountSettingsOpen(false);
    setCreateAccountOpen(false);
    chat.disconnect();
  }

  async function signOut() {
    // The server revokes the token before it answers, so stop member requests first.
    setSigningOut(true);
    try {
      await endPersistentLogin();
      clearLocalSession();
      setAuthRevision((revision) => revision + 1);
    } catch (error) {
      console.error("Unable to sign out.", error);
      toast.error(t("errors.connection"));
    } finally {
      setSigningOut(false);
    }
  }

  async function deleteMyAccount() {
    if (!account) return;

    try {
      await deleteAccount(account.token);
    } catch (cause) {
      throw cause instanceof AccountError
        ? cause
        : new AccountError("connection");
    }

    await signOut();
    // The server cut the connection off when the account went; that is not an error to show.
    chat.clearError();
  }

  function closeProfile() {
    setProfileOpen(false);
    setAccountOpen(false);
    setAccountSettingsOpen(false);
  }

  function openAccountCreation() {
    closeProfile();
    setCreateAccountOpen(true);
  }

  // Who the profile dialog shows: whoever is connected, in a room or not, and otherwise the account's.
  const profile: ProfileSubject | null = chat.session
    ? chat.session
    : account
      ? {
          role: "member",
          nickname: account.nickname,
          avatar: account.avatar,
          picture: account.picture,
          age: account.age,
          birthDate: account.birthDate,
        }
      : null;

  // While connected the chat connection makes the change (and the copy of the account here follows it, below); with
  // none, the account itself is changed on the server.
  async function saveProfile(changes: ProfileChanges): Promise<ActionResult> {
    if (chat.session) return chat.updateProfile(changes);
    if (!account) return { ok: false, error: "forbidden" };

    try {
      const saved = await updateAccountProfile(account.token, changes);
      const {
        age: _age,
        picture: _picture,
        birthDate: _birthDate,
        ...rest
      } = account;
      const next: Account = {
        ...rest,
        username: saved.username ?? account.username,
        nickname: saved.nickname,
        ...(saved.picture ? { picture: saved.picture } : {}),
        avatar: saved.avatar,
        ...(saved.age === undefined ? {} : { age: saved.age }),
        ...(saved.birthDate === undefined
          ? {}
          : { birthDate: saved.birthDate }),
      };

      saveAccount(next);
      setAccount(next);
      return { ok: true };
    } catch (cause) {
      return {
        ok: false,
        error: cause instanceof AccountError ? cause.code : "connection",
        ...(cause instanceof AccountError &&
        cause.retryAfterSeconds !== undefined
          ? { retryAfterSeconds: cause.retryAfterSeconds }
          : {}),
      };
    }
  }

  async function handleNickname(
    nickname: string,
    avatar: Avatar,
    picture: string,
    humanToken?: string,
  ) {
    if (!pendingRoom) return;

    if (await otherTabHasRoom(pendingRoom.slug)) {
      setPendingRoom(null);
      return;
    }

    // The plain avatar is what the server gives anyone who sends none, so it is not sent or kept.
    const chosen = avatar === PLAIN_AVATAR ? undefined : avatar;

    if (
      !(await chat.connect(nickname, { avatar: chosen, picture, humanToken }))
    )
      return;

    saveSession({
      nickname,
      ...(chosen ? { avatar: chosen } : {}),
      picture,
      guestIds: chat.guestIds(),
      ...resumeDetails(),
    });
    const room = pendingRoom;

    // The name may be somebody else's in that room: then the dialog stays, with the reason, for another one.
    dropHeldScroll();
    const joined = await chat.joinRoom(room.slug);
    if (joined.ok || joined.error !== NAME_TAKEN) setPendingRoom(null);
  }

  async function acceptMember(
    session: AccountSession,
    targetRoomSlug?: string,
  ) {
    const persistent = await beginPersistentSession(session.token);
    if (persistent.kind !== "member") throw new AccountError("connection");
    const member = accountOf(persistent.session);
    saveAccount(member);
    setAccount(member);
    setAuthRevision((revision) => revision + 1);
    const slug = targetRoomSlug ?? chat.roomSlug;
    const direct = loadDirect();
    if (
      !(await chat.connect(member.nickname, {
        token: member.token,
        previousGuestIds: chat.guestIds(),
        threads: direct.threads,
        blockedIds: direct.blockedIds,
        blockedPeople: direct.blockedPeople,
        openGuestId: direct.openGuestId,
      }))
    )
      throw new AccountError("connection");
    saveSession({
      nickname: member.nickname,
      token: member.token,
      guestIds: chat.guestIds(),
      ...resumeDetails(),
    });
    if (slug) await chat.joinRoom(slug);
  }

  async function claimAccount(input: PasswordClaim) {
    await acceptMember(await chat.claimAccount(input));
    setCreateAccountOpen(false);
    setProfileOpen(true);
  }

  async function handleSignIn(
    email: string,
    password: string,
    humanToken?: string,
  ) {
    setSignInError(null);
    chat.clearError();
    setSigningIn(true);

    try {
      if (!email.includes("@")) {
        await acceptMember(
          await signInPassword(email, password, humanToken),
          signInRoom.current?.slug,
        );
        signInRoom.current = null;
        setModeratorOpen(false);
        return;
      }
      const slug = signInRoom.current?.slug ?? chat.roomSlug;
      const moderator = await signInModerator(email, password, humanToken);
      const persistent = await beginPersistentSession(moderator.token);
      if (persistent.kind !== "moderator") throw new AccountError("connection");

      if (!(await chat.connect(persistent.name, { token: persistent.token })))
        return;

      saveSession({
        nickname: persistent.name,
        token: persistent.token,
        guestIds: chat.guestIds(),
        ...resumeDetails(),
      });
      saveModerator({ nickname: persistent.name, token: persistent.token });
      setAuthRevision((revision) => revision + 1);
      if (slug) await chat.joinRoom(slug);
      signInRoom.current = null;
      setModeratorOpen(false);
    } catch (cause) {
      setSignInError(
        cause instanceof SignInError || cause instanceof AccountError
          ? cause.code
          : "connection",
      );
    } finally {
      setSigningIn(false);
    }
  }

  function clearDialogErrors() {
    setSignInError(null);
    chat.clearError();
  }

  function handleCancel() {
    setPendingRoom(null);
    clearDialogErrors();
    // Still in a room (the guest was only trying another one): its address stays.
    if (!chat.roomSlug && slugFromPath(location.pathname)) {
      navigate(LOBBY_PATH, { replace: true });
    }
  }

  // What the effects that run on a change of the room or of the address have to read as it is now.
  const latest = useRef({
    chat,
    rooms: knownRooms,
    handleSelect,
    location,
    navigate,
    signedIn: false,
    clearLocalSession,
  });
  latest.current = {
    chat,
    rooms: knownRooms,
    handleSelect,
    location,
    navigate,
    signedIn:
      Boolean(account || deferredModerator) ||
      chat.session?.role === "moderator",
    clearLocalSession,
  };

  // Signing out in one tab signs this one out too, but a guest has nothing shared to lose.
  useEffect(
    () =>
      onSignedOutElsewhere(() => {
        if (latest.current.signedIn) latest.current.clearLocalSession();
      }),
    [],
  );

  // The message that a room is full goes once the numbers show it was full and now has room.
  useEffect(() => {
    if (chat.error !== "room_full") {
      sawFull.current = false;
      return;
    }

    const room = latest.current.rooms.find(
      (candidate) => candidate.slug === attemptedRoom.current,
    );

    if (!room || typeof room.memberCount !== "number") return;

    if (
      typeof room.maxMembers === "number" &&
      room.memberCount >= room.maxMembers
    ) {
      sawFull.current = true;
    } else if (sawFull.current) {
      latest.current.chat.clearError();
    }
  }, [chat.error, roomsState, chat.adminCounts]);

  // The other tabs are told when this one is in a room, and this one leaves its room when another takes over.
  useEffect(() => {
    tabs.setInRoom(inRoom);
  }, [tabs, inRoom]);
  useEffect(
    () =>
      tabs.onDisplaced(() => {
        const { chat: current, navigate: go } = latest.current;

        if (!current.roomSlug) return;

        setElsewhere({ slug: current.roomSlug });
        void current.leaveRoom();
        go(LOBBY_PATH, { replace: true });
      }),
    [tabs],
  );

  // The address says where the guest is, so a reload (or a shared link) can put them back. Entering a room adds a
  // history entry and leaving adds another, which is what makes the browser's back button leave the room.
  const previousRoom = useRef<string | null>(null);
  useEffect(() => {
    const slug = chat.roomSlug;
    const { location, navigate } = latest.current;

    if (slug) {
      if (
        location.pathname !== roomPath(slug) &&
        overviewRoomSlug(location.pathname, location.state) !== slug
      )
        navigate(roomPath(slug), {
          replace: slugFromPath(location.pathname) === slug,
        });
    } else if (previousRoom.current && location.pathname !== LOBBY_PATH) {
      navigate(LOBBY_PATH);
    }

    previousRoom.current = slug;
  }, [chat.roomSlug]);

  // The tab's guest is remembered while they are connected, and forgotten as soon as the connection ends for good.
  const wasConnected = useRef(false);
  useEffect(() => {
    if (chat.status === "idle") {
      if (wasConnected.current) {
        const moderator = chat.error === "replaced" ? loadModerator() : null;
        clearSession({ keepModerator: chat.error === "replaced" });
        if (moderator) setDeferredSession(moderator);
      }
      wasConnected.current = false;
    } else {
      wasConnected.current = true;
    }
  }, [chat.status, chat.error]);

  // Every connection has its own guest id and its own secret for resuming; the latest ones are what the next page
  // load has to present, and the ids used so far are what keeps earlier messages shown as the guest's.
  useEffect(() => {
    rememberConnection({
      guestIds: chat.ownGuestIds,
      resume: chat.resume(),
    });
    // `chat.resume()` reads what the connection was last given, which has changed whenever the session has.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chat.ownGuestIds, chat.session]);

  // A change to the profile is what a reload has to bring the guest back as.
  useEffect(() => {
    if (chat.session && chat.session.role !== "moderator") {
      rememberProfile({
        nickname: chat.session.nickname,
        avatar: chat.session.avatar,
        picture: chat.session.picture,
        age: chat.session.age,
        birthDate: chat.session.birthDate,
      });
    }
  }, [chat.session]);

  const invalidatePersistentLogin = useEffectEvent(() => {
    clearLocalSession();
    toast.error(t("errors.invalid_token"), { id: "persistent-session" });
  });

  useEffect(() => {
    let cancelled = false;
    let running = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let expiresAt = 0;
    const refresh = async () => {
      if (running) return;
      running = true;
      if (timer) clearTimeout(timer);
      try {
        const marked = hasPersistentSession();
        const current = marked ? null : (loadAccount() ?? loadModerator());
        if (!marked && !current?.token) {
          if (!cancelled) setAuthReady(true);
          return;
        }
        const session = marked
          ? await renewPersistentLogin()
          : await beginPersistentSession(current!.token!);
        if (cancelled || !hasPersistentSession()) return;
        applyPersistentSession.current(session);
        expiresAt =
          session.kind === "member"
            ? session.session.expiresAt
            : session.expiresAt;
        setAuthReady(true);
        toast.dismiss("persistent-session");
        timer = setTimeout(
          () => void refresh(),
          Math.max(1000, Math.floor((expiresAt - Date.now()) / 2)),
        );
      } catch (cause) {
        if (cancelled) return;
        if (cause instanceof AccountError && cause.code === "invalid_token") {
          if (hasPersistentSession() || loadAccount() || loadModerator())
            invalidatePersistentLogin();
          setAuthReady(true);
        } else {
          console.error("Unable to renew the persistent session.", cause);
          toast.error(t("errors.connection"), { id: "persistent-session" });
          timer = setTimeout(() => void refresh(), 10_000);
        }
      } finally {
        running = false;
      }
    };
    const onVisible = () => {
      if (
        document.visibilityState === "visible" &&
        expiresAt &&
        Date.now() >= expiresAt - 30_000
      )
        void refresh();
    };
    void refresh();
    window.addEventListener("focus", onVisible);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      window.removeEventListener("focus", onVisible);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [authRevision, t]);

  // What a signed-in person changes about themselves is kept in the account on the server; the copy in this browser
  // follows, so the header and the next visit show the same.
  useEffect(() => {
    const session = chat.session;
    if (session?.role !== "member") return;

    setAccount((current) => {
      if (
        !current ||
        ((session.username === undefined ||
          current.username === session.username) &&
          current.nickname === session.nickname &&
          current.avatar === session.avatar &&
          current.picture === session.picture &&
          current.age === session.age &&
          current.birthDate === session.birthDate)
      ) {
        return current;
      }

      const {
        age: _age,
        picture: _picture,
        birthDate: _birthDate,
        ...rest
      } = current;
      const next: Account = {
        ...rest,
        username: session.username ?? current.username,
        nickname: session.nickname,
        ...(session.picture ? { picture: session.picture } : {}),
        ...(session.avatar ? { avatar: session.avatar } : {}),
        ...(session.age === undefined ? {} : { age: session.age }),
        ...(session.birthDate === undefined
          ? {}
          : { birthDate: session.birthDate }),
      };

      saveAccount(next);
      return next;
    });
  }, [chat.session]);

  // Private conversations live only in the page, so what is open is kept for a reload. Not before there is a
  // connection: a reloaded page starts empty and must not overwrite what it is about to restore.
  useEffect(() => {
    if (chat.status === "idle") return;

    saveDirect({
      threads: chat.direct.threads,
      blockedIds: chat.direct.blockedIds,
      blockedPeople: chat.direct.blockedPeople,
      openGuestId: chat.direct.active?.guestId,
    });
  }, [
    chat.status,
    chat.direct.threads,
    chat.direct.blockedIds,
    chat.direct.blockedPeople,
    chat.direct.active?.guestId,
  ]);

  // Arriving at a room's address (a reload, a link): wait for the rooms, then join as the guest this tab already was,
  // or ask who they are. Arriving at the lobby, the guest this tab already was is connected again, as they were when
  // they left a room, so that they are not somebody else for having reloaded there.
  const restored = useRef(false);
  // No dependency list on purpose: it runs after every render until the rooms have arrived, then once for good.
  useEffect(() => {
    if (restored.current || !authReady) return;

    const slug =
      slugFromPath(location.pathname) ??
      overviewRoomSlug(location.pathname, location.state);

    if (!slug) {
      // Not before the rooms have been asked for: a connection made in the first moments of the page is closed again by
      // React's remount in development, and the connection hook then waits for it for good.
      if (roomsState.status === "loading") return;

      restored.current = true;
      const saved = loadSession();
      if (saved) {
        void (async () => {
          try {
            if (saved.token && (await tabs.otherInRoom())) {
              setDeferredSession(saved);
              setElsewhere({ slug: null });
            } else {
              await reconnect(saved);
            }
          } finally {
            setSettled(true);
          }
        })();
      } else setSettled(true);
      return;
    }

    if (roomsState.status === "error") {
      // The room cannot be looked for; the lobby says so.
      setSettled(true);
      return;
    }

    if (roomsState.status !== "ready") return;
    restored.current = true;

    const room = roomsState.rooms.find((candidate) => candidate.slug === slug);

    if (!room) {
      // Not in the list: perhaps one only an admin can enter, which the server tells of once they are connected. Whoever
      // this tab already was is brought back either way, and the server says whether the room is theirs.
      const saved = loadSession();

      if (!saved) {
        navigate(LOBBY_PATH, { replace: true });
        setSettled(true);
        return;
      }

      void (async () => {
        if (await otherTabHasRoom(slug)) {
          setDeferredSession(saved);
        } else if (!(await reconnect(saved))) {
          navigate(LOBBY_PATH, { replace: true });
        } else if (!(await chat.joinRoom(slug)).ok) {
          navigate(LOBBY_PATH, { replace: true });
        }

        setSettled(true);
      })();
      return;
    }

    const saved = loadSession();

    if (!saved) {
      // Back from signing in with a provider, to the room that was being joined: the account says who they are.
      const member = loadAccount();

      if (member) {
        void (async () => {
          if (!(await otherTabHasRoom(room.slug)))
            await joinAsMember(room, member);
          setSettled(true);
        })();
        return;
      }

      setPendingRoom(room);
      setSettled(true);
      return;
    }

    void (async () => {
      if (await otherTabHasRoom(room.slug)) {
        setDeferredSession(saved);
        setSettled(true);
        return;
      }

      if (!(await reconnect(saved))) {
        setPendingRoom(room);
        setSettled(true);
        return;
      }

      const joined = await chat.joinRoom(room.slug);

      if (!joined.ok) {
        // Somebody in the room has the guest's name: they are asked for another instead of being sent away.
        if (joined.error === NAME_TAKEN) setPendingRoom(room);
        else navigate(LOBBY_PATH, { replace: true });
      }

      setSettled(true);
    })();
  });

  // The back and forward buttons: the address changed under us, so the room follows it.
  const seenLocation = useRef(location.key);
  useEffect(() => {
    if (seenLocation.current === location.key) return;
    seenLocation.current = location.key;
    if (navigationType !== "POP") return;

    const { chat, rooms, handleSelect, location: here } = latest.current;
    const slug =
      slugFromPath(here.pathname) ??
      overviewRoomSlug(here.pathname, here.state);

    if (!slug) {
      clearPendingRoom();
      if (chat.roomSlug) void chat.leaveRoom();
      return;
    }

    const room = rooms.find((candidate) => candidate.slug === slug);
    if (room && slug !== chat.roomSlug) void handleSelect(room);
  }, [location.key, navigationType]);

  const signInProps = {
    returnPath: signInRoom.current
      ? roomPath(signInRoom.current.slug)
      : location.pathname,
    signingIn,
    error: signInError ?? chat.error,
    onSignIn: (email: string, password: string, humanToken?: string) =>
      void handleSignIn(email, password, humanToken),
    onCancel: () => {
      setModeratorOpen(false);
      clearDialogErrors();
      signInRoom.current = null;
      handleCancel();
    },
  };

  const simulationIdentity =
    settled && chat.session?.admin ? chat.session.guestId : null;
  const inTestLab = Boolean(
    simulationIdentity && chat.roomSlug && isTestingRoom(chat.roomSlug),
  );
  const [simulationState, setSimulationState] = useState<{
    identity: string | null;
    value: MemberSimulation | null;
  }>({ identity: null, value: null });
  let retainedSimulation = simulationState.value;
  if (simulationIdentity !== simulationState.identity) {
    retainedSimulation =
      inTestLab && chat.session
        ? createMemberSimulation(chat.session, t("admin.members.bio"))
        : null;
    setSimulationState({
      identity: simulationIdentity,
      value: retainedSimulation,
    });
  } else if (inTestLab && !retainedSimulation && chat.session) {
    retainedSimulation = createMemberSimulation(
      chat.session,
      t("admin.members.bio"),
    );
    setSimulationState({
      identity: simulationIdentity,
      value: retainedSimulation,
    });
  }
  useSyncExternalStore(
    retainedSimulation?.subscribe ?? subscribeNoSimulation,
    retainedSimulation?.snapshot ?? emptySimulationSnapshot,
    emptySimulationSnapshot,
  );
  const memberSimulation =
    inTestLab ||
    (!account?.token &&
      retainedSimulation?.people.some((person) => person.favorite))
      ? retainedSimulation
      : null;
  const scenarioRooms = inTestLab
    ? (memberSimulation?.scenarioRooms ?? [])
    : [];
  const sidebarUnread = roomHistory.rooms.reduce(
    (total, room) =>
      roomHistory.muted.includes(room.slug) ||
      !knownRooms.some((known) => known.slug === room.slug)
        ? total
        : Math.min(
            SIDEBAR_UNREAD_EXACT_LIMIT + 1,
            total + (roomUnread.unread[room.slug] ?? 0),
          ),
    Math.min(
      SIDEBAR_UNREAD_EXACT_LIMIT + 1,
      unreadCount + scenarioRooms.reduce((sum, room) => sum + room.unread, 0),
    ),
  );
  const previousTestLab = useRef({ identity: simulationIdentity, inTestLab });
  useEffect(() => {
    if (
      previousTestLab.current.inTestLab &&
      !inTestLab &&
      previousTestLab.current.identity === simulationIdentity
    )
      retainedSimulation?.leaveTestLab();
    previousTestLab.current = { identity: simulationIdentity, inTestLab };
  }, [inTestLab, simulationIdentity, retainedSimulation]);
  useEffect(() => {
    if (!memberSimulation || !inTestLab) return;
    const present = new Set(chat.members.map((person) => person.guestId));
    const remembered = chat.messages
      .flatMap((message) => [
        {
          guestId: message.guestId,
          nickname: message.nickname,
          role: message.role,
          avatar: message.avatar,
          picture: message.picture,
        },
        ...(message.mentions ?? []),
      ])
      .filter(
        (person) =>
          person.role === "member" &&
          person.guestId.startsWith("fake-") &&
          !present.has(person.guestId) &&
          memberSimulation.targetFor(person.guestId) === null,
      );
    memberSimulation.setPeople(chat.members, remembered);
    memberSimulation.setRoomMessages(chat.messages);
  }, [memberSimulation, inTestLab, chat.members, chat.messages]);

  const adminTools = chat.session?.admin ? (
    <Suspense fallback={null}>
      <AdminMenu
        open={reloadUi.adminTools}
        onToggle={() => reloadUi.setAdminTools(!reloadUi.adminTools)}
        room={testRoom}
        roomSlug={chat.roomSlug}
        queueTest={chat.session.queueTest ?? { enabled: false, ahead: 0 }}
        actAsModerator={chat.session.actAsModerator === true}
        crowd={chat.crowd?.roomSlug === testRoom?.slug ? chat.crowd : null}
        previewPeople={
          chat.roomSlug === testRoom?.slug
            ? Math.max(
                chat.crowd?.people ?? 0,
                chat.members.filter((member) =>
                  member.guestId.startsWith("fake-"),
                ).length,
              )
            : 0
        }
        onTool={chat.adminTool}
        onAdvance={
          chat.queue &&
          chat.session.queueTest?.enabled &&
          chat.session.adminRooms?.some(
            (room) => room.slug === chat.queue?.roomSlug,
          )
            ? () =>
                chat.adminTool("admin:queue:advance", {
                  slug: chat.queue?.roomSlug,
                })
            : undefined
        }
      />
    </Suspense>
  ) : undefined;

  const announcementBanner = chat.announcement ? (
    <AnnouncementBanner
      announcement={chat.announcement}
      onDismiss={chat.dismissAnnouncement}
    />
  ) : null;
  const lobbyError = !pendingRoom && !moderatorOpen && chat.error;
  const sidebarRooms: SidebarRoom[] = roomHistory.rooms.flatMap((visit) => {
    const room = knownRooms.find((item) => item.slug === visit.slug);
    if (!room) return [];
    return [
      {
        ...visit,
        name: sidebarRoomName(room),
        theme: room.category ?? "casual",
        memberCount:
          room.slug === chat.roomSlug
            ? chat.members.filter((member) => member.role !== "moderator")
                .length
            : room.memberCount,
        selected: room.slug === chat.roomSlug,
        favorite: roomHistory.favorites.includes(room.slug),
        muted: roomHistory.muted.includes(room.slug),
        unread: roomUnread.unread[room.slug],
        onFavorite: () => roomHistory.toggleFavorite(room.slug),
        onToggleNotifications: () => roomHistory.toggleMuted(room.slug),
        onOpen: (commit) => handleSelect(room, commit),
        onRemove: () => roomHistory.remove(room.slug),
      },
    ];
  });
  sidebarRooms.push(
    ...scenarioRooms.map((room) => ({
      slug: room.id,
      name: t(
        room.messageCount > 1
          ? "admin.members.scenarioRoomMany"
          : "admin.members.scenarioRoomOne",
      ),
      theme: "casual",
      selected: false,
      favorite: false,
      muted: false,
      unread: room.unread,
      memberCount: room.memberCount,
      visitedAt: room.createdAt,
      lastActivityAt: room.createdAt,
      onFavorite: undefined,
      onToggleNotifications: undefined,
      onOpen: () => memberSimulation?.readScenarioRoom(room.id),
      onRemove: () => memberSimulation?.removeScenarioRoom(room.id),
      scenarioMessages: Array.from({ length: room.messageCount }, (_, index) =>
        t(`admin.members.roomMessage${index + 1}`),
      ),
    })),
  );
  const outsideRoom =
    page === "terms" || page === "privacy" ? (
      <LegalPage page={page} state={legalState} retry={retryLegal} />
    ) : page === "about" ? (
      <AboutPage />
    ) : (
      <Lobby
        notice={
          announcementBanner || lobbyError ? (
            <>
              {announcementBanner}
              {lobbyError && (
                <ErrorAlert code={lobbyError} onDismiss={chat.clearError} />
              )}
            </>
          ) : undefined
        }
        state={
          !settled
            ? { status: "loading" }
            : roomsState.status === "ready" && adminRooms.length > 0
              ? { status: "ready", rooms: knownRooms }
              : roomsState
        }
        onRetry={retry}
        onSelect={(room) => void handleSelect(room)}
        onNavigate={(page) => navigate(`/${page}`)}
      />
    );

  const content = (
    <IdentityProvider value={identities}>
      <ReloadUiContext value={{ ...reloadUi, ready: settled }}>
        <PageFrame
          roomSlug={chat.roomSlug && chat.session ? chat.roomSlug : undefined}
          lobby={!inRoom && !page}
          surfaceRoomSlug={
            pendingRoom?.slug ??
            signInRoom.current?.slug ??
            (chat.session ? (chat.roomSlug ?? undefined) : undefined)
          }
          flush={chatLayout || !page}
          wide={chatLayout}
          header={
            !settled && startedInRoom.current ? (
              <></>
            ) : (
              <>
                {chatLayout ? (
                  <div className="header-group flex min-w-0 items-center gap-inline">
                    {(!mobileSidebar || !inRoom) && (
                      <HeaderControl>
                        <SidebarToggle
                          open={sidebarOpen}
                          unread={sidebarUnread}
                          aria-controls={
                            inRoom
                              ? `room-sidebar-${chat.roomSlug}`
                              : "account-chat-sidebar"
                          }
                          onClick={(event) => {
                            setFocusSidebar(event.detail === 0);
                            if (autoHideSidebar) setMembersRoom(null);
                            else setSidebarOpen(!sidebarOpen);
                          }}
                          className={`relative shrink-0 focus-visible:outline-2 focus-visible:outline-indigo-400 ${inRoom ? "hidden min-[701px]:grid" : ""}`}
                        />
                      </HeaderControl>
                    )}
                    {mobileSidebar && inRoom && (
                      <span
                        ref={setSidebarToggleTarget}
                        className="inline-flex shrink-0 min-[701px]:hidden"
                      />
                    )}
                    <SiteHeaderBrand
                      onHome={() => {
                        if (roomHomeAction.current) roomHomeAction.current();
                        else reloadUi.setMenu("rooms");
                      }}
                    />
                  </div>
                ) : page ? (
                  <Link
                    to={LOBBY_PATH}
                    className="inline-flex items-center gap-inline"
                  >
                    <BrandMark name={t("app.title")} />
                  </Link>
                ) : (
                  <h1
                    className={
                      settled || !startedInRoom.current
                        ? "inline-flex items-center gap-inline"
                        : "sr-only"
                    }
                  >
                    <BrandMark name={t("app.title")} />
                  </h1>
                )}
                <div
                  className={
                    chatLayout
                      ? "contents"
                      : "flex shrink-0 items-center gap-1 sm:gap-2 md:contents"
                  }
                >
                  <div
                    className={
                      chatLayout
                        ? "header-group relative flex shrink-0 items-center gap-inline"
                        : "relative flex shrink-0 items-center gap-1 sm:gap-2"
                    }
                  >
                    {settled &&
                      !account &&
                      !chat.session &&
                      !deferredModerator && (
                        <Button
                          icon={LogIn}
                          title={t("nickname.signIn")}
                          onClick={() => {
                            clearDialogErrors();
                            setModeratorOpen(true);
                          }}
                        >
                          <span className="max-[360px]:sr-only">
                            {t("nickname.signIn")}
                          </span>
                        </Button>
                      )}
                    {!chat.queue && testLab && (
                      <HeaderControl variant="auth">
                        <a
                          href={roomPath(testLab.slug)}
                          aria-current={
                            activeRoomView === testLab.slug ? "page" : undefined
                          }
                          aria-label={t(
                            chat.roomSlug === testLab.slug
                              ? "lobby.open"
                              : "lobby.join",
                            { name: testLab.name },
                          )}
                          className={`no-underline focus-visible:outline-2 focus-visible:outline-indigo-400 ${
                            activeRoomView === testLab.slug
                              ? "bg-surface-selected! hover:bg-surface-active!"
                              : ""
                          }`}
                          onClick={(event) => {
                            if (
                              event.button !== 0 ||
                              event.metaKey ||
                              event.ctrlKey ||
                              event.shiftKey ||
                              event.altKey
                            )
                              return;
                            event.preventDefault();
                            if (chat.roomSlug === testLab.slug)
                              roomChatAction.current?.();
                            else void handleSelect(testLab);
                          }}
                        >
                          {testLab.name}
                        </a>
                      </HeaderControl>
                    )}
                    {!chat.queue && adminTools}
                    <MainMenu
                      onSettings={() => setSettingsOpen(true)}
                      pending={!settled}
                      edgeAligned={chatLayout}
                      profile={
                        chat.session
                          ? {
                              nickname: chat.session.nickname,
                              detail:
                                chat.session.role === "member"
                                  ? account?.username
                                  : chat.session.role === "guest"
                                    ? t("account.guest")
                                    : undefined,
                              avatar: chat.session.avatar,
                              picture: chat.session.picture,
                              moderator: chat.session.role === "moderator",
                              guest: chat.session.role === "guest",
                              onCreateAccount: openAccountCreation,
                              onSignIn: () => {
                                clearDialogErrors();
                                setModeratorOpen(true);
                              },
                              onProfile: () => setProfileOpen(true),
                              onAccountSettings:
                                chat.session.role === "guest"
                                  ? undefined
                                  : () => setAccountSettingsOpen(true),
                              onSignOut: signOut,
                            }
                          : account
                            ? {
                                nickname: account.nickname,
                                detail: account.username,
                                avatar: account.avatar,
                                picture: account.picture,
                                onProfile: () => setAccountOpen(true),
                                onAccountSettings: () =>
                                  setAccountSettingsOpen(true),
                                onSignOut: signOut,
                              }
                            : deferredModerator
                              ? {
                                  nickname: deferredModerator.nickname,
                                  moderator: true,
                                  onProfile: () => {
                                    profileAfterTakeover.current = true;
                                    setElsewhere({ slug: null });
                                  },
                                  onSignOut: signOut,
                                }
                              : undefined
                      }
                    />
                  </div>
                </div>
              </>
            )
          }
        >
          {(inRoom || page) && announcementBanner}
          <ViewTransition
            viewKey={chatLayout ? "chat-layout" : (page ?? "lobby")}
            depth={inRoom || page ? 1 : 0}
            hold={
              (!settled && startedInRoom.current) ||
              (signingIn && Boolean(signInRoom.current))
            }
            resetScroll={!inRoom}
          >
            {chat.roomSlug && chat.session ? (
              <Suspense
                fallback={
                  <div
                    aria-busy="true"
                    className="grid flex-1 place-items-center py-8"
                  >
                    <LoaderCircle
                      aria-hidden="true"
                      className="size-6 animate-spin text-neutral-400"
                    />
                  </div>
                }
              >
                <ChatRoom
                  key={chat.roomSlug}
                  roomSlug={chat.roomSlug}
                  roomName={currentRoom?.name ?? chat.roomSlug}
                  introName={
                    isTestingRoom(chat.roomSlug)
                      ? (currentRoom?.name ?? chat.roomSlug)
                      : undefined
                  }
                  roomTheme={currentRoom?.category ?? "casual"}
                  roomCategoryName={t(
                    `lobby.categories.${
                      roomTheme(chat.roomSlug).group === "admin"
                        ? "admin"
                        : (currentRoom?.category ?? "casual")
                    }.title`,
                  )}
                  headerRoomsAction={roomHomeAction}
                  headerRoomAction={roomChatAction}
                  conversationOpenAction={roomConversationOpen}
                  onRoomViewActiveChange={(active) =>
                    setActiveRoomView((current) =>
                      active
                        ? chat.roomSlug
                        : current === chat.roomSlug
                          ? null
                          : current,
                    )
                  }
                  roomHistory={sidebarRooms}
                  currentRoomActions={{
                    favorite: roomHistory.favorites.includes(chat.roomSlug),
                    muted: roomHistory.muted.includes(chat.roomSlug),
                    onFavorite: () => {
                      if (chat.roomSlug)
                        roomHistory.toggleFavorite(chat.roomSlug);
                    },
                    onToggleNotifications: () => {
                      if (chat.roomSlug) roomHistory.toggleMuted(chat.roomSlug);
                    },
                  }}
                  onRoomInteraction={() => {
                    if (chat.roomSlug)
                      roomHistory.recordInteraction(chat.roomSlug);
                  }}
                  roomHistoryError={
                    roomHistory.error ?? roomReads.error ?? roomUnread.error
                  }
                  sidebarOpen={sidebarOpen}
                  membersOpen={membersRoom === chat.roomSlug}
                  onMembersOpenChange={(open) =>
                    setMembersRoom(open ? chat.roomSlug : null)
                  }
                  onMembersVisibleChange={(visible) =>
                    setVisibleMembersRoom((current) =>
                      visible
                        ? chat.roomSlug
                        : current === chat.roomSlug
                          ? null
                          : current,
                    )
                  }
                  focusSidebar={focusSidebar}
                  unreadCount={sidebarUnread}
                  sidebarToggleTarget={sidebarToggleTarget}
                  roomsOverview={(close, onNavigate, enter) => (
                    <RoomsOverview
                      loading={roomsState.status === "loading"}
                      hero={
                        <RoomsHero
                          icons={heroIcons}
                          title={t("lobby.heroTagline")}
                          description={t("lobby.intro")}
                        />
                      }
                      onNavigate={onNavigate}
                    >
                      <RoomDirectory
                        state={
                          roomsState.status === "ready"
                            ? {
                                status: "ready",
                                rooms: knownRooms.map((room) =>
                                  room.slug === chat.roomSlug
                                    ? {
                                        ...room,
                                        memberCount: chat.members.filter(
                                          (member) =>
                                            member.role !== "moderator",
                                        ).length,
                                      }
                                    : room,
                                ),
                              }
                            : roomsState
                        }
                        currentRoom={chat.roomSlug ?? undefined}
                        disabled={chat.status !== "connected"}
                        onRetry={retry}
                        onSelect={(room) => {
                          if (room.slug === chat.roomSlug) {
                            close();
                            return;
                          }
                          let committed = false;
                          void handleSelect(room, (update) => {
                            committed = true;
                            enter(update);
                          }).then(() => {
                            if (!committed) close();
                          });
                        }}
                      />
                    </RoomsOverview>
                  )}
                  sitePage={(page, onNavigate) => (
                    <RoomSitePage
                      key={page}
                      page={page}
                      state={legalState}
                      retry={retryLegal}
                      onNavigate={onNavigate}
                      onBrowseRooms={() => onNavigate("rooms")}
                    />
                  )}
                  onLeave={() => void chat.leaveRoom()}
                  maxMembers={currentRoom?.maxMembers}
                  session={chat.session}
                  ownGuestIds={chat.ownGuestIds}
                  connected={chat.status === "connected"}
                  members={chat.members}
                  messages={chat.messages}
                  roomCheckpoint={chat.roomCheckpoint}
                  onRoomObserved={markRoomObserved}
                  events={chat.roomEvents}
                  showMovements={showMovements}
                  messageHistory={chat.messageHistory}
                  onLoadOlder={() => void chat.loadOlder()}
                  error={chat.error}
                  retryAfterSeconds={chat.retryAfterSeconds}
                  onClearError={chat.clearError}
                  onSend={async (text, replyTo) => {
                    const slug = chat.roomSlug;
                    const sent = await chat.sendMessage(text, replyTo);
                    if (sent && slug) roomHistory.recordInteraction(slug);
                    return sent;
                  }}
                  onReact={async (messageId, emoji) => {
                    const slug = chat.roomSlug;
                    if ((await chat.react(messageId, emoji)) && slug)
                      roomHistory.recordInteraction(slug);
                  }}
                  onReport={async (...args) => {
                    const slug = chat.roomSlug;
                    const result = await chat.reportMessage(...args);
                    if (result.ok && slug) roomHistory.recordInteraction(slug);
                    return result;
                  }}
                  onReportWithdrawn={chat.clearMessageReports}
                  onAnnounce={async (text) => {
                    const slug = chat.roomSlug;
                    const result = await chat.sendAnnouncement(text);
                    if (result.ok && slug) roomHistory.recordInteraction(slug);
                    return result;
                  }}
                  announcements={chat.announcements}
                  direct={chat.direct}
                  typing={chat.typing}
                  idleDeadline={chat.idleDeadline}
                />
              </Suspense>
            ) : signedInShell ? (
              <SignedInShell
                page={page}
                sidebarOpen={sidebarOpen}
                mobile={mobileSidebar}
                onSidebarChange={setSidebarOpen}
                focusSidebar={focusSidebar}
                homeAction={roomHomeAction}
                onHome={() => navigate(LOBBY_PATH)}
                rooms={sidebarRooms}
                roomHistoryError={
                  roomHistory.error ?? roomReads.error ?? roomUnread.error
                }
                direct={chat.direct}
                selfGuestId={chat.session?.guestId ?? ""}
              >
                {outsideRoom}
              </SignedInShell>
            ) : (
              outsideRoom
            )}
          </ViewTransition>
        </PageFrame>

        {settled && settingsOpen && (
          <SettingsDialog
            movements={{
              checked: showMovements,
              onChange: changeShowMovements,
            }}
            notifications={{
              value: notificationSound,
              onChange: soundPreferences.change,
              status: soundToken ? soundPreferences.status : undefined,
              onRetry: soundPreferences.retry,
            }}
            retention={{
              value: messageRetention.value,
              onChange: messageRetention.change,
              status: messageRetention.status,
              onRetry: messageRetention.retry,
            }}
            onClose={() => {
              soundPreferences.flush();
              setSettingsOpen(false);
            }}
          />
        )}

        {settled && profile && (
          <ProfileDialog
            open={
              profileOpen ||
              accountOpen ||
              accountSettingsOpen ||
              createAccountOpen
            }
            accountSettings={accountSettingsOpen}
            onClose={() => {
              closeProfile();
              setCreateAccountOpen(false);
            }}
            creation={
              createAccountOpen && profile.role === "guest" ? (
                <CreateAccountForm
                  nickname={profile.nickname}
                  returnPath={location.pathname}
                  onClaim={claimAccount}
                />
              ) : undefined
            }
            profile={profile}
            onSave={saveProfile}
            account={account}
            onDelete={deleteMyAccount}
            onPasswordChanged={() => {
              if (!account || profile.role !== "member") return;
              const next = { ...account, hasPassword: true };
              saveAccount(next);
              setAccount(next);
            }}
            onCreateAccount={openAccountCreation}
            staffToken={
              profile.role === "moderator" ? loadSession()?.token : undefined
            }
          />
        )}

        {(shownRoom || signInRoom.current) && (
          <NicknameDialog
            open={
              pendingRoom !== null ||
              (moderatorOpen && Boolean(signInRoom.current))
            }
            signInForm={
              moderatorOpen ? <ModeratorForm {...signInProps} /> : undefined
            }
            connecting={chat.status === "connecting"}
            error={chat.error}
            onSubmit={(nickname, avatar, picture, humanToken) =>
              void handleNickname(nickname, avatar, picture, humanToken)
            }
            onCancel={moderatorOpen ? signInProps.onCancel : handleCancel}
            onSignIn={() => {
              signInRoom.current = pendingRoom;
              clearDialogErrors();
              setPendingRoom(null);
              setModeratorOpen(true);
            }}
            termsVersion={termsVersion}
            returnPath={roomPath((shownRoom ?? signInRoom.current)!.slug)}
          />
        )}

        {chat.queue && !pendingRoom && (
          <QueueDialog
            room={
              knownRooms.find((room) => room.slug === chat.queue?.roomSlug)
                ?.name ?? chat.queue.roomSlug
            }
            position={chat.queue.position}
            tools={adminTools}
            onClose={() => {
              void chat.cancelQueue();
              if (!chat.roomSlug && slugFromPath(location.pathname))
                navigate(LOBBY_PATH, { replace: true });
            }}
          />
        )}

        {shownElsewhere && !pendingRoom && (
          <TabNotice
            open={elsewhere !== null}
            onUseHere={() => void takeOverRoom()}
            onClose={() => {
              profileAfterTakeover.current = false;
              setElsewhere(null);
            }}
          />
        )}

        {settled && moderatorOpen && !signInRoom.current && (
          <ModeratorDialog {...signInProps} />
        )}
      </ReloadUiContext>
    </IdentityProvider>
  );
  // A guest's conversations are asked for with the id and secret of their connection.
  const guestCredential =
    chat.session?.role === "guest" && chat.session.resumeSecret
      ? `guest:${chat.session.guestId}.${chat.session.resumeSecret}`
      : null;
  return (
    <MemberFeaturesProvider
      token={
        settled && !signingOut ? (account?.token ?? guestCredential) : null
      }
      staffProfile={settled && profile?.role === "moderator"}
      staffToken={
        profile?.role === "moderator" ? loadSession()?.token : undefined
      }
      guest={!account?.token && Boolean(guestCredential)}
      retention={messageRetention}
      identity={
        memberSimulation && simulationIdentity
          ? `simulation:${simulationIdentity}`
          : (account?.username ??
            account?.token ??
            (guestCredential ? `guest:${chat.session?.guestId}` : null))
      }
      simulation={memberSimulation}
      simulationFavoritesOnly={Boolean(memberSimulation && !inTestLab)}
      onConversationMissing={() => reloadUi.setPrivateChat(null, true)}
      onConversationOpen={() => roomConversationOpen.current?.()}
      inRoom={chatLayout}
      onOpenOwnProfile={() => setProfileOpen(true)}
      onOpenOverlay={() => setProfileOpen(false)}
      onMutePerson={(target, muted) =>
        chat.direct.setMuted(
          memberSimulation?.personFor(target)?.guestId ?? target,
          muted,
        )
      }
      ownId={chat.session?.guestId}
      typing={chat.typing}
    >
      {content}
    </MemberFeaturesProvider>
  );
}
