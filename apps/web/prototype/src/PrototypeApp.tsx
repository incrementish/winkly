import {
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  type SyntheticEvent,
} from "react";
import { useTranslation } from "react-i18next";
import { i18n as prototypeI18n } from "./i18n";
import { Avatar as DiceBearAvatar, Style } from "@dicebear/core";
import lorelei from "@dicebear/styles/lorelei.json";
import {
  Flame,
  Heart,
  Mars,
  MoreHorizontal,
  NonBinary,
  PanelRightClose,
  UsersRound,
  Venus,
  type LucideIcon,
} from "lucide-react";
import { onMessageKey } from "../../legacy/messageKeys";
import { usePictureUri } from "../../legacy/chat/pictureImage";
import {
  accountOf,
  clearAccount,
  loadAccount,
  saveAccount,
} from "../../legacy/account";
import {
  AccountError,
  fetchAccount,
  fetchStaffSession,
  fetchRooms,
  localizeRoom,
  SignInError,
  type Room,
} from "../../legacy/api";
import {
  clearSession,
  loadSession,
  loadModerator,
  onSignedOutElsewhere,
  saveModerator,
  saveSession,
} from "../../legacy/session";
import { ageFromBirthDate } from "../../legacy/profile";
import { loadShowMovements, saveShowMovements } from "../../legacy/preferences";
import { useNotificationPreferences } from "../../legacy/useNotificationPreferences";
import { prepareNotificationSound } from "../../legacy/notificationSound";
import { notificationChannel } from "../../../../shared/notificationPreferences.mjs";
import { getCountryCode, getCountryFlag } from "./countries";
import type { Partner } from "../../legacy/chat/direct";
import type { PrototypeMessageInputHandle } from "../../components/chat/MessageComposer/PrototypeMessageInput";
import { MessageComposer } from "../../components/chat/MessageComposer/MessageComposer";
import {
  PersonActionMenu,
  RoomActionMenu,
} from "../../components/chat/ChatActionMenu/ChatActionMenu";
import { useRowNavigation } from "../../legacy/rowNavigation";
import type { LegalPageName } from "../../legacy/legal";
import { AboutPage } from "../../legacy/components/AboutPage";
import { CONTACT_EMAIL } from "../../legacy/config";
import { claimAccount } from "./claimAccount";
import { en as legalEn } from "../../../admin/src/seed/legal/en";
import { da as legalDa } from "../../../admin/src/seed/legal/da";
import { SignInDialog } from "../../components/auth/SignInDialog/SignInDialog";
import { AccountControls } from "../../components/auth/AccountControls/AccountControls";
import { MessageBubble } from "../../components/chat/MessageBubble/MessageBubble";
import type { ChatFilter as Filter } from "../../components/chat/ChatFilters/ChatFilters";
import { MessageActions } from "../../components/chat/MessageActions/MessageActions";
import { MessageRow } from "../../components/chat/MessageRow/MessageRow";
import {
  MessageList,
  MessageSearchResults,
} from "../../components/chat/MessageList/MessageList";
import { MessageText } from "../../components/chat/MessageText/MessageText";
import { MessageContent } from "../../components/chat/MessageText/MessageContent";
import { messageParts } from "../../legacy/chat/gifs";
import { RoomMembersSidebar } from "../../components/people/RoomMembersSidebar/RoomMembersSidebar";
import { ChatSidebar } from "../../components/chat/ChatSidebar/ChatSidebar";
import { LegalPage } from "../../components/layout/LegalPage/LegalPage";
import { ScrollArea } from "../../components/layout/ScrollArea/ScrollArea";
import { SiteFooter } from "../../components/layout/SiteFooter/SiteFooter";
import { RoomsOverview } from "../../components/rooms/RoomsOverview/RoomsOverview";
import { LiveRoomList } from "../../components/rooms/LiveRoomList/LiveRoomList";
import {
  LiveRoomChat,
  LiveRoomSidebar,
} from "../../components/rooms/LiveRoomChat/LiveRoomChat";
import { useLiveChat } from "./chat/useLiveChat";
import {
  clearLiveRooms,
  loadLiveRooms,
  saveLiveRooms,
} from "./chat/liveRoomSession";
import { MessageQuote } from "../../components/chat/MessageQuote/MessageQuote";
import { MessageReactions } from "../../components/chat/MessageReactions/MessageReactions";
import { MessageSearch } from "../../components/chat/MessageSearch/MessageSearch";
import { ConversationHeader } from "../../components/chat/ConversationHeader/ConversationHeader";
import { ConversationNotice } from "../../components/chat/ConversationNotice/ConversationNotice";
import {
  ConversationEvent,
  type ConversationEventData,
} from "../../components/chat/ConversationEvent/ConversationEvent";
import { ConversationIntro } from "../../components/chat/ConversationIntro/ConversationIntro";
import { HistoryControls } from "../../components/chat/HistoryControls/HistoryControls";
import { AppLayout, AppShell } from "../../components/layout/AppShell/AppShell";
import { SidebarListItem } from "../../components/layout/SidebarListItem/SidebarListItem";
import {
  SidebarList,
  SidebarListEmpty,
} from "../../components/layout/SidebarList/SidebarList";
import { SiteHeader } from "../../components/layout/SiteHeader/SiteHeader";
import {
  allMemberCategories,
  memberCategoryIcons,
  MemberFilters,
  type MemberCategory,
} from "../../components/people/MemberFilters/MemberFilters";
import { RoomListItem } from "../../components/rooms/RoomListItem/RoomListItem";
import { RoomSection } from "../../components/rooms/RoomSection/RoomSection";
import { RoomsHero } from "../../components/rooms/RoomsHero/RoomsHero";
import { NotificationGroup } from "../../components/notifications/NotificationGroup/NotificationGroup";
import { NotificationPopover } from "../../components/notifications/NotificationPopover/NotificationPopover";
import {
  ReportConfirmationDialog,
  ReportDetailsDialog,
  type Report,
} from "../../components/moderation/ReportDialog/ReportDialog";
import { Avatar } from "../../components/people/Avatar/Avatar";
import { MessageAvatar } from "../../components/people/Avatar/MessageAvatar";
import { MemberCategoryLabel } from "../../components/people/MemberCategoryLabel/MemberCategoryLabel";
import { IconButton } from "../../components/ui/IconButton/IconButton";
import {
  Conversation,
  ConversationLayout,
} from "../../components/layout/Conversation/Conversation";
import { ProfileDialog } from "../../components/people/ProfileDialog/ProfileDialog";
import {
  OwnProfileEditor,
  type OwnProfile,
} from "../../components/people/OwnProfileDialog/OwnProfileDialog";
import { SettingsDialog } from "../../components/people/SettingsDialog/SettingsDialog";
import {
  FavoriteTag,
  MutedTag,
  SafetyTags,
} from "../../components/people/PersonTags/PersonTags";
import {
  browserNavigation,
  type PrototypeNavigation,
} from "./prototypeNavigation";
import "./style.css";

type ReplyTarget = {
  messageId: string;
  author: string;
  avatarName: string;
  authorId?: string;
  text: string;
};

type Message = {
  id?: string;
  author: string;
  authorId?: string;
  text: string;
  own?: boolean;
  time?: string;
  sentAt: string;
  replyTo?: ReplyTarget;
  receivedReactions?: { author: string; emoji: string }[];
};

type ChatEvent = ConversationEventData & {
  afterMessage: number;
};

type ChatNotification = {
  id: string;
  kind: "message" | "mention" | "reply" | "reaction" | "request";
  label: string;
  labelKey?:
    | "newMessage"
    | "contactRequest"
    | "reactionNotification"
    | "replyNotification"
    | "mentionNotification";
  labelValues?: { name: string; emoji?: string };
  when: string;
  messageId?: string;
  read?: boolean;
};

type Chat = {
  id: string;
  name: string;
  kind: "room" | "person";
  initials: string;
  color: string;
  status: string;
  preview: string;
  time: string;
  activityAt?: number;
  unreadCount?: number;
  notifications?: ChatNotification[];
  contact?: {
    initiator: "you" | "them";
    when: string;
    message: string;
    sentAt: string;
  };
  contactState?: "pending" | "accepted" | "declined";
  messages: Message[];
  events?: ChatEvent[];
};

type RoomMember = {
  id: string;
  name: string;
  gender: "Woman" | "Man" | "Non-binary" | "Other";
  age: number;
  color: string;
  own?: boolean;
  moderator?: boolean;
};

type DiscoverRoom = {
  id: string;
  name: string;
  listName?: string;
  description: string;
  category:
    "Men" | "Women" | "Trans & non-binary" | "Casual" | "Dating" | "Naughty";
  color: string;
  people: number;
  starter: string;
  isRegion?: boolean;
};

const danishRegions = [
  { id: "sjaelland", name: "Sjælland" },
  { id: "fyn", name: "Fyn" },
  { id: "jylland", name: "Jylland" },
  { id: "bornholm", name: "Bornholm" },
];

const discoverRooms: DiscoverRoom[] = [
  ...(["Men", "Women"] as const).flatMap((category, genderIndex) =>
    [
      { id: "all-ages", name: "All ages" },
      { id: "18-25", name: "18–25" },
      { id: "26-35", name: "26–35" },
      { id: "36-49", name: "36–49" },
      { id: "50-64", name: "50–64" },
      { id: "65-plus", name: "65+" },
      ...danishRegions,
    ].map(({ id, name }, index) => ({
      id: `${category.toLowerCase()}-${id}`,
      name: `${category} seeking ${category.toLowerCase()} · ${name}`,
      listName: name,
      description: `For ${category.toLowerCase()} seeking ${category.toLowerCase()}.`,
      category,
      color: genderIndex === 0 ? "blue" : "peach",
      people: [38, 34, 28, 21, 15, 42, 24, 19, 26, 17][index],
      starter: "Hello everyone! What brings you here today?",
      isRegion: danishRegions.some((region) => region.id === id),
    })),
  ),
  {
    id: "trans-men",
    name: "Trans · Men",
    listName: "Trans men",
    description: "For trans men and people interested in meeting them.",
    category: "Trans & non-binary",
    color: "blue",
    people: 16,
    starter: "Hello everyone! How is your day going?",
  },
  {
    id: "trans-women",
    name: "Trans · Women",
    listName: "Trans women",
    description: "For trans women and people interested in meeting them.",
    category: "Trans & non-binary",
    color: "peach",
    people: 19,
    starter: "Hello everyone! How is your day going?",
  },
  {
    id: "non-binary",
    name: "Non-binary",
    listName: "Non-binary",
    description: "For non-binary people and people interested in meeting them.",
    category: "Trans & non-binary",
    color: "lavender",
    people: 14,
    starter: "Hello everyone! How is your day going?",
  },
  {
    id: "trans-dating",
    name: "Trans · Dating",
    listName: "Dating",
    description:
      "For trans and non-binary people and those interested in dating them.",
    category: "Trans & non-binary",
    color: "mint",
    people: 23,
    starter: "What do you enjoy doing on a first date?",
  },
  ...[
    { id: "lounge", name: "Lounge" },
    { id: "support", name: "Support" },
    ...danishRegions,
  ].map(({ id, name }, index) => ({
    id: `trans-${id}`,
    name: `Trans · ${name}`,
    description:
      "For trans and non-binary people and those interested in meeting them.",
    category: "Trans & non-binary" as const,
    color: "lavender",
    people: [24, 18, 12, 14, 16, 11][index],
    starter: "Hello everyone! How is your day going?",
    isRegion: danishRegions.some((region) => region.id === id),
  })),
  {
    id: "lounge",
    name: "Lounge",
    description: "Say hello and meet people.",
    category: "Casual",
    color: "lavender",
    people: 42,
    starter: "",
  },
  {
    id: "singles",
    name: "Singles",
    description: "Meet other singles and chat.",
    category: "Dating",
    color: "peach",
    people: 68,
    starter: "What's your idea of a perfect first date?",
  },
  {
    id: "flirting",
    name: "Flirting",
    description: "Flirt and get to know people.",
    category: "Dating",
    color: "gold",
    people: 53,
    starter: "What's the best conversation starter you've heard?",
  },
  {
    id: "casual-dating",
    name: "Casual Dating",
    description: "Meet people for casual dating.",
    category: "Dating",
    color: "blue",
    people: 29,
    starter: "What do you enjoy doing when you meet someone new?",
  },
  {
    id: "casual-connections",
    name: "Meet People",
    description: "Chat without expectations.",
    category: "Casual",
    color: "mint",
    people: 46,
    starter: "What brings you here tonight?",
  },
  ...danishRegions.map(({ id, name }, index) => ({
    id: `dating-${id}`,
    name: `Dating · ${name}`,
    description: `Meet people in ${name}.`,
    category: "Dating" as const,
    color: "peach",
    people: [35, 22, 30, 12][index],
    starter: "What do you enjoy doing on a first date?",
    isRegion: true,
  })),
  {
    id: "sex-and-intimacy",
    name: "Naughty Chat",
    description: "Chat about sex and intimacy.",
    category: "Naughty",
    color: "peach",
    people: 56,
    starter: "What makes a conversation about intimacy feel comfortable?",
  },
  {
    id: "desires",
    name: "Fantasy",
    description: "Talk about fantasies.",
    category: "Naughty",
    color: "lavender",
    people: 41,
    starter: "What helps you talk openly about your desires?",
  },
  {
    id: "kink",
    name: "BDSM",
    description: "Talk about BDSM and boundaries.",
    category: "Naughty",
    color: "gold",
    people: 34,
    starter: "How do you start a conversation about boundaries?",
  },
  {
    id: "swingers",
    name: "Swingers",
    description: "Chat about the swinger lifestyle.",
    category: "Naughty",
    color: "mint",
    people: 27,
    starter: "What do you enjoy about the lifestyle?",
  },
  {
    id: "after-dark",
    name: "Extreme",
    description: "Talk about adventurous interests.",
    category: "Naughty",
    color: "blue",
    people: 49,
    starter: "What helps you talk openly about boundaries?",
  },
  {
    id: "serious-dating",
    name: "Serious Dating",
    description: "Meet people looking for a relationship.",
    category: "Dating",
    color: "mint",
    people: 31,
    starter: "What do you value most in a relationship?",
  },
  {
    id: "creative",
    name: "Creative",
    description: "Share what you're making.",
    category: "Casual",
    color: "gold",
    people: 18,
    starter: "",
  },
  {
    id: "coffee-chat",
    name: "Coffee Chat",
    description: "Relax and chat.",
    category: "Casual",
    color: "peach",
    people: 32,
    starter: "What are you up to today?",
  },
  {
    id: "friendship",
    name: "Friendship",
    description: "Make new friends.",
    category: "Casual",
    color: "mint",
    people: 27,
    starter: "What do you like doing with friends?",
  },
  {
    id: "music",
    name: "Music",
    description: "Share what you're listening to.",
    category: "Casual",
    color: "lavender",
    people: 22,
    starter: "What have you been listening to lately?",
  },
  {
    id: "movies",
    name: "Movies & TV",
    description: "Talk about what you're watching.",
    category: "Casual",
    color: "blue",
    people: 20,
    starter: "Seen anything good lately?",
  },
  {
    id: "gaming",
    name: "Gaming",
    description: "Chat about games.",
    category: "Casual",
    color: "gold",
    people: 19,
    starter: "What are you playing lately?",
  },
  {
    id: "food",
    name: "Food",
    description: "Share food and cooking ideas.",
    category: "Casual",
    color: "peach",
    people: 17,
    starter: "What's your favorite meal?",
  },
  {
    id: "night-owls",
    name: "Night Owls",
    description: "Chat late into the night.",
    category: "Casual",
    color: "lavender",
    people: 25,
    starter: "Anyone else still awake?",
  },
  {
    id: "dating-over-30",
    name: "30+",
    description: "Dating and chat for adults 30 and over.",
    category: "Dating",
    color: "blue",
    people: 28,
    starter: "What's your favorite way to meet someone?",
  },
  {
    id: "dating-over-50",
    name: "50+",
    description: "Dating and chat for adults 50 and over.",
    category: "Dating",
    color: "gold",
    people: 22,
    starter: "What makes a great date for you?",
  },
  {
    id: "desire",
    name: "Desire",
    description: "Talk about desires.",
    category: "Naughty",
    color: "peach",
    people: 31,
    starter: "What helps you talk openly about desires?",
  },
  {
    id: "fetishes",
    name: "Fetishes",
    description: "Talk about fetishes.",
    category: "Naughty",
    color: "lavender",
    people: 26,
    starter: "How do you talk about your interests?",
  },
  {
    id: "roleplay",
    name: "Roleplay",
    description: "Talk about roleplay.",
    category: "Naughty",
    color: "gold",
    people: 23,
    starter: "What makes a good roleplay scenario?",
  },
  {
    id: "toys",
    name: "Toys",
    description: "Chat about adult toys.",
    category: "Naughty",
    color: "mint",
    people: 20,
    starter: "What would you recommend to a beginner?",
  },
  {
    id: "dirty-talk",
    name: "Dirty Talk",
    description: "Chat about dirty talk.",
    category: "Naughty",
    color: "blue",
    people: 18,
    starter: "What makes flirting fun for you?",
  },
];

const roomSections: {
  category: DiscoverRoom["category"];
  title: string;
  description: string;
  icon: LucideIcon;
}[] = [
  {
    category: "Casual",
    title: "Casual",
    description: "Chat and meet people.",
    icon: UsersRound,
  },
  {
    category: "Dating",
    title: "Dating",
    description: "Dating, flirting, and relationships.",
    icon: Heart,
  },
  {
    category: "Naughty",
    title: "Naughty",
    description: "Sex, fantasies, and more.",
    icon: Flame,
  },
  {
    category: "Men",
    title: "Men",
    description: "For men seeking men.",
    icon: Mars,
  },
  {
    category: "Women",
    title: "Women",
    description: "For women seeking women.",
    icon: Venus,
  },
  {
    category: "Trans & non-binary",
    title: "Trans & non-binary",
    description: "For trans and non-binary people and those interested.",
    icon: NonBinary,
  },
];

const roomThemes: Record<DiscoverRoom["category"], string> = {
  Casual: "casual",
  Naughty: "naughty",
  Dating: "dating",
  "Trans & non-binary": "trans",
  Men: "men",
  Women: "women",
};

const liveRoomCategories = {
  Casual: "casual",
  Dating: "dating",
  Naughty: "naughty",
  Men: "men",
  Women: "women",
  "Trans & non-binary": "trans",
} as const;

function roomForChat(id: string) {
  const room = discoverRooms.find((item) => item.id === id);
  if (!room) throw new Error(`Unknown room: ${id}`);
  return room;
}

function chatRoomTheme(chat: Chat) {
  if (chat.kind !== "room") return undefined;
  return roomThemes[roomForChat(chat.id).category];
}

function roomListName(room: DiscoverRoom, sectionTitle: string) {
  const prefix =
    room.category === "Trans & non-binary" ? "Trans" : sectionTitle;
  return room.listName ?? room.name.replace(`${prefix} · `, "");
}

function roomFullName(room: DiscoverRoom) {
  if (room.category === "Men" || room.category === "Women") return room.name;
  const section = roomSections.find((item) => item.category === room.category);
  if (!section) throw new Error(`Unknown room category: ${room.category}`);
  return `${section.title} · ${roomListName(room, section.title)}`;
}

function localizedRoomListName(room: DiscoverRoom, locale: string) {
  const t = prototypeI18n.getFixedT(locale, "prototype");
  return t(`roomNames.${roomListName(room, room.category)}`);
}

function localizedRoomFullName(room: DiscoverRoom, locale: string) {
  const t = prototypeI18n.getFixedT(locale, "prototype");
  const category =
    room.category === "Men"
      ? t("menSeekingMen")
      : room.category === "Women"
        ? t("womenSeekingWomen")
        : t(`roomSections.${room.category}.title`);
  return `${category} · ${localizedRoomListName(room, locale)}`;
}

function localizedRoomDescription(room: DiscoverRoom, locale: string) {
  const t = prototypeI18n.getFixedT(locale, "prototype");
  const key =
    room.category === "Men" || room.category === "Women"
      ? room.category.toLowerCase()
      : room.category === "Trans & non-binary" &&
          !["trans-men", "trans-women", "non-binary", "trans-dating"].includes(
            room.id,
          )
        ? "trans"
        : room.category === "Dating" && room.isRegion
          ? "dating-region"
          : room.id;
  return t(`roomDescriptions.${key}`, {
    name: localizedRoomListName(room, locale),
  });
}

const roomMembers: Record<string, RoomMember[]> = {
  lounge: [
    {
      id: "n7q2f6d4",
      name: "Alex Morgan",
      gender: "Non-binary",
      age: 29,
      color: "lavender",
      own: true,
    },
    {
      id: "4g8m2x9c",
      name: "Maya Jensen",
      gender: "Woman",
      age: 28,
      color: "peach",
    },
    {
      id: "r7m4t2k9",
      name: "Maya Jensen",
      gender: "Woman",
      age: 33,
      color: "mint",
    },
    {
      id: "b6p3r8j1",
      name: "Sam Rivera",
      gender: "Man",
      age: 34,
      color: "mint",
    },
    {
      id: "p9w2k7f4",
      name: "Avery Taylor",
      gender: "Other",
      age: 25,
      color: "blue",
    },
    {
      id: "x4j5n8q2",
      name: "Morgan Lee",
      gender: "Other",
      age: 41,
      color: "gold",
      moderator: true,
    },
  ],
  creative: [
    {
      id: "n7q2f6d4",
      name: "Alex Morgan",
      gender: "Non-binary",
      age: 29,
      color: "lavender",
      own: true,
    },
    {
      id: "k3v6a9d2",
      name: "Jules",
      gender: "Non-binary",
      age: 31,
      color: "mint",
    },
    {
      id: "p9w2k7f4",
      name: "Avery Taylor",
      gender: "Other",
      age: 25,
      color: "lavender",
    },
    {
      id: "h2c7z5m8",
      name: "Nora Hansen",
      gender: "Woman",
      age: 37,
      color: "peach",
    },
    {
      id: "x4j5n8q2",
      name: "Morgan Lee",
      gender: "Other",
      age: 41,
      color: "gold",
      moderator: true,
    },
  ],
};

type PersonProfile = {
  age?: number;
  gender?: RoomMember["gender"];
  country: string;
  languages: string[];
  hobbies: string[];
  openTo: string[];
  interestedIn: string[];
  sexualInterests: string[];
  about: string;
};

const personProfiles: Partial<Record<string, PersonProfile>> = {
  n7q2f6d4: {
    country: "Denmark",
    languages: ["Danish", "English"],
    hobbies: ["Music", "Coffee", "Travel"],
    openTo: ["Chat", "Friendship"],
    interestedIn: ["Everyone"],
    sexualInterests: ["Flirting", "Cuddling"],
    about: "Just here to chat.",
  },
  "4g8m2x9c": {
    country: "Denmark",
    languages: ["Danish", "English"],
    hobbies: ["Coffee", "Walking", "Photography"],
    openTo: ["Chat", "Friendship", "Dating"],
    interestedIn: ["Men", "Women", "Non-binary people"],
    sexualInterests: ["Kissing", "Sensual touch", "Cuddling"],
    about: "Always up for a good conversation and a walk outdoors.",
  },
  r7m4t2k9: {
    country: "Denmark",
    languages: ["Danish", "English"],
    hobbies: ["Music", "Cooking", "Travel"],
    openTo: ["Chat", "Friendship"],
    interestedIn: ["Everyone"],
    sexualInterests: ["Flirting", "Cuddling"],
    about: "Enjoys good food and meeting new people.",
  },
  b6p3r8j1: {
    country: "Spain",
    languages: ["Spanish", "English"],
    hobbies: ["Music", "Cooking", "Travel"],
    openTo: ["Chat", "Friendship", "One-night stand"],
    interestedIn: ["Women", "Trans people"],
    sexualInterests: ["Flirting", "Sensual touch", "Roleplay"],
    about: "Enjoys trying new recipes and making weekend plans.",
  },
  p9w2k7f4: {
    country: "Canada",
    languages: ["English", "French"],
    hobbies: ["Art", "Books", "Gaming"],
    openTo: ["Chat", "Friendship", "Relationship"],
    interestedIn: ["Everyone"],
    sexualInterests: ["Kissing", "Cuddling", "Roleplay"],
    about: "Curious about creative ideas and the people behind them.",
  },
  x4j5n8q2: {
    country: "United Kingdom",
    languages: ["English"],
    hobbies: ["Community", "Gardening", "Music"],
    openTo: ["Chat", "Friendship"],
    interestedIn: ["Everyone"],
    sexualInterests: ["Cuddling", "Sensual touch"],
    about: "Enjoys helping people feel welcome and sharing ideas.",
  },
  k3v6a9d2: {
    country: "France",
    languages: ["French", "English"],
    hobbies: ["Design", "Art", "Film"],
    openTo: ["Chat", "Dating", "Casual encounters"],
    interestedIn: ["Women", "Non-binary people", "Trans people"],
    sexualInterests: ["Flirting", "Roleplay", "Bondage"],
    about: "Loves exploring new ideas and creative projects.",
  },
  h2c7z5m8: {
    country: "Norway",
    languages: ["Norwegian", "English"],
    hobbies: ["Crafts", "Nature", "Reading"],
    openTo: ["Chat", "Friendship", "Relationship"],
    interestedIn: ["Men", "Women"],
    sexualInterests: ["Kissing", "Cuddling", "Sensual touch"],
    about: "Usually working on a creative project or planning a hike.",
  },
  y5t9b3s6: {
    age: 32,
    gender: "Man",
    country: "South Korea",
    languages: ["Korean", "English"],
    hobbies: ["Photography", "Food", "Film"],
    openTo: ["Chat", "Dating", "Relationship"],
    interestedIn: ["Men", "Trans people"],
    sexualInterests: ["Flirting", "Kissing", "Sensual touch"],
    about: "Enjoys discovering new places and sharing recommendations.",
  },
  e8r4p6w1: {
    age: 30,
    gender: "Non-binary",
    country: "Australia",
    languages: ["English"],
    hobbies: ["Music", "Travel", "Cooking"],
    openTo: ["Chat", "Friendship", "One-night stand"],
    interestedIn: ["Everyone"],
    sexualInterests: ["Flirting", "Roleplay", "Bondage"],
    about: "Always looking for a new recipe or a great playlist.",
  },
};

const initialChats: Chat[] = [
  {
    id: "lounge",
    name: "Casual · Lounge",
    kind: "room",
    initials: "TL",
    color: "lavender",
    status: "5 people here",
    preview: "Sam: Count me in!",
    time: "2 min",
    messages: [
      {
        author: "Maya",
        authorId: "4g8m2x9c",
        text: "Hey everyone! How is your day going?",
        time: "Today at 10:24",
        sentAt: "Today at 10:24",
      },
      {
        author: "Maya",
        authorId: "r7m4t2k9",
        text: "Hi! Going well, thanks for asking.",
        sentAt: "Today at 10:24",
      },
      {
        author: "Alex",
        text: "Pretty good! Finally taking a little break.",
        own: true,
        sentAt: "Today at 10:25",
      },
      {
        author: "Sam",
        authorId: "b6p3r8j1",
        text: "Same here. Anyone doing anything fun this weekend?",
        sentAt: "Today at 10:26",
      },
      {
        author: "Maya",
        authorId: "4g8m2x9c",
        text: "Thinking about going for a walk if the weather stays nice.",
        sentAt: "Today at 10:30",
      },
      {
        author: "Alex",
        text: "That sounds like a good plan!",
        own: true,
        time: "Today at 10:32",
        sentAt: "Today at 10:32",
      },
      {
        author: "Sam",
        authorId: "b6p3r8j1",
        text: "Count me in! It's been too long since we all caught up.",
        sentAt: "Today at 10:33",
      },
    ],
  },
  {
    id: "4g8m2x9c",
    name: "Maya Jensen",
    kind: "person",
    initials: "MJ",
    color: "peach",
    status: "Active now",
    preview: "Looking forward to it!",
    time: "12 min",
    unreadCount: 2,
    contact: {
      initiator: "them",
      when: "2 days ago",
      message: "Hi! It would be lovely to get to know you.",
      sentAt: "2 days ago at 14:30",
    },
    messages: [
      {
        author: "Maya",
        text: "Hey! It was so nice catching up the other day.",
        time: "Today at 9:41",
        sentAt: "Today at 9:41",
      },
      {
        author: "Alex",
        text: "It really was! We should do it again soon.",
        own: true,
        sentAt: "Today at 9:43",
      },
      {
        author: "Maya",
        text: "Definitely. Are you free this weekend?",
        sentAt: "Today at 9:45",
      },
      {
        author: "Alex",
        text: "Saturday works for me. Maybe coffee and a walk?",
        own: true,
        time: "Today at 10:05",
        sentAt: "Today at 10:05",
      },
      {
        author: "Maya",
        text: "That sounds perfect ☕",
        sentAt: "Today at 10:06",
      },
      {
        author: "Maya",
        text: "Looking forward to it!",
        sentAt: "Today at 10:07",
      },
    ],
  },
  {
    id: "b6p3r8j1",
    name: "Sam Rivera",
    kind: "person",
    initials: "SR",
    color: "mint",
    status: "Active now",
    preview: "You: See you there!",
    time: "1 h",
    contact: {
      initiator: "you",
      when: "Last week",
      message: "Hey Sam, would you like to chat?",
      sentAt: "Last week at 16:20",
    },
    messages: [
      {
        author: "Sam",
        text: "Are you joining us later?",
        time: "Today at 8:30",
        sentAt: "Today at 8:30",
      },
      {
        author: "Alex",
        text: "Absolutely. See you there!",
        own: true,
        sentAt: "Today at 8:32",
      },
    ],
    events: [
      {
        kind: "blocked",
        sentAt: "Today at 10:35",
        afterMessage: 2,
        sourceRoom: "Casual · Lounge",
      },
    ],
  },
  {
    id: "creative",
    name: "Casual · Creative",
    kind: "room",
    initials: "CC",
    color: "gold",
    status: "5 people here",
    preview: "Nora: I'd like to share mine too.",
    time: "3 h",
    notifications: [
      {
        id: "creative-reaction",
        kind: "reaction",
        label: "Avery reacted ❤️ to your message",
        labelKey: "reactionNotification",
        labelValues: { name: "Avery", emoji: "❤️" },
        when: "Today at 6:40",
        messageId: "creative-history-399",
      },
      {
        id: "creative-reply",
        kind: "reply",
        label: "Jules replied to you",
        labelKey: "replyNotification",
        labelValues: { name: "Jules" },
        when: "Today at 4:59",
        messageId: "creative-history-299",
      },
      {
        id: "creative-mention",
        kind: "mention",
        label: "Jules mentioned you",
        labelKey: "mentionNotification",
        labelValues: { name: "Jules" },
        when: "Today at 3:19",
        messageId: "creative-history-199",
      },
    ],
    messages: [
      ...Array.from({ length: 495 }, (_, index): Message => {
        const minute = String(index % 60).padStart(2, "0");
        const sentAt = `Today at ${Math.floor(index / 60)}:${minute}`;
        const own = index === 298 || index === 399;
        return {
          id: `creative-history-${index}`,
          author: own ? "Alex" : index % 2 === 0 ? "Avery" : "Jules",
          authorId: own ? undefined : index % 2 === 0 ? "p9w2k7f4" : "k3v6a9d2",
          own,
          receivedReactions:
            index === 399 ? [{ author: "Avery", emoji: "❤️" }] : undefined,
          replyTo:
            index === 299
              ? {
                  messageId: "creative-history-298",
                  author: "Alex",
                  avatarName: "Alex",
                  text: "Here is the chat layout I've been working on.",
                }
              : undefined,
          text:
            index === 199
              ? "@Alex Morgan, could you share the chat layout you were working on?"
              : index === 298
                ? "Here is the chat layout I've been working on."
                : index === 299
                  ? "That layout looks great, @Alex Morgan! I like the simpler header."
                  : index === 399
                    ? "A slightly simpler version of the layout."
                    : [
                        "I've been sketching some ideas for a new project.",
                        "What inspired the colors you chose?",
                        "I like how that brings everything together.",
                        "Taking a short break, then back to making things.",
                        "Has anyone tried a different approach?",
                      ][index % 5],
          time:
            index % 25 === 0 || index === 199 || index === 299 || index === 399
              ? sentAt
              : undefined,
          sentAt,
        };
      }),
      {
        author: "Jules",
        authorId: "k3v6a9d2",
        text: "What is everyone working on this week?",
        time: "Today at 8:15",
        sentAt: "Today at 8:15",
      },
      {
        author: "Alex",
        text: "Trying out some new ideas for a chat layout.",
        own: true,
        sentAt: "Today at 8:17",
      },
      {
        author: "Jules",
        authorId: "k3v6a9d2",
        text: "Love this idea",
        sentAt: "Today at 8:18",
      },
      {
        author: "Avery",
        authorId: "p9w2k7f4",
        text: "I'm looking forward to seeing everyone's ideas.",
        sentAt: "Today at 8:18",
      },
      {
        author: "Nora",
        authorId: "h2c7z5m8",
        text: "I'd like to share mine too.",
        sentAt: "Today at 8:19",
      },
    ],
  },
  {
    id: "y5t9b3s6",
    name: "Leo Park",
    kind: "person",
    initials: "LP",
    color: "blue",
    status: "Offline",
    preview: "Thanks for sharing that!",
    time: "Yesterday",
    contact: {
      initiator: "them",
      when: "Last month",
      message: "Hi Alex, I enjoyed our conversation in the room!",
      sentAt: "Last month at 19:45",
    },
    messages: [
      {
        author: "Leo",
        text: "Thanks for sharing that!",
        time: "Yesterday at 18:12",
        sentAt: "Yesterday at 18:12",
      },
    ],
    events: [
      { kind: "blocked-by", sentAt: "Yesterday at 18:14", afterMessage: 1 },
    ],
  },
  {
    id: "h2c7z5m8",
    name: "Nora Hansen",
    kind: "person",
    initials: "NH",
    color: "peach",
    status: "Active 2 hours ago",
    preview: "You: Thanks for understanding.",
    time: "2 h",
    contact: {
      initiator: "them",
      when: "Yesterday",
      message: "Hi, would you like to keep chatting?",
      sentAt: "Yesterday at 11:30",
    },
    messages: [
      {
        author: "Nora",
        text: "That sounds lovely!",
        time: "Today at 12:15",
        sentAt: "Today at 12:15",
      },
      {
        author: "Nora",
        text: "Thanks for letting me know.",
        sentAt: "Today at 12:19",
      },
      {
        author: "Alex",
        text: "Thanks for understanding.",
        own: true,
        sentAt: "Today at 12:20",
      },
    ],
    events: [
      {
        kind: "message-reported",
        messageText: "I'd like to share mine too.",
        sourceRoom: "Casual · Creative",
        sentAt: "Today at 12:16",
        afterMessage: 1,
      },
      {
        kind: "message-report-withdrawn",
        messageText: "I'd like to share mine too.",
        sentAt: "Today at 12:18",
        afterMessage: 1,
      },
    ],
  },
  {
    id: "e8r4p6w1",
    name: "Jamie Lee",
    kind: "person",
    initials: "JL",
    color: "mint",
    status: "Active yesterday",
    preview: "Thanks for understanding.",
    time: "Yesterday",
    contact: {
      initiator: "you",
      when: "3 days ago",
      message: "Hi Jamie, it was nice meeting you!",
      sentAt: "3 days ago at 15:10",
    },
    messages: [
      {
        author: "Jamie",
        text: "It was great to catch up!",
        time: "Yesterday at 17:20",
        sentAt: "Yesterday at 17:20",
      },
      {
        author: "Alex",
        text: "Talk soon!",
        own: true,
        sentAt: "Yesterday at 17:21",
      },
      {
        author: "Jamie",
        text: "Thanks for giving me another chance.",
        sentAt: "Yesterday at 17:24",
      },
      {
        author: "Alex",
        text: "I appreciate that.",
        own: true,
        sentAt: "Yesterday at 17:25",
      },
      {
        author: "Jamie",
        text: "Thanks for understanding.",
        sentAt: "Yesterday at 17:29",
      },
    ],
    events: [
      {
        kind: "message-reported",
        messageText: "It was great to catch up!",
        sentAt: "Yesterday at 17:22",
        afterMessage: 2,
      },
      {
        kind: "message-report-withdrawn",
        messageText: "It was great to catch up!",
        sentAt: "Yesterday at 17:23",
        afterMessage: 2,
      },
      { kind: "blocked-by", sentAt: "Yesterday at 17:26", afterMessage: 4 },
      { kind: "unblocked-by", sentAt: "Yesterday at 17:28", afterMessage: 4 },
      {
        kind: "person-reported",
        sentAt: "Yesterday at 17:30",
        afterMessage: 5,
      },
    ],
  },
  {
    id: "k3v6a9d2",
    name: "Jules",
    kind: "person",
    initials: "JU",
    color: "mint",
    status: "Active now",
    preview: "I'd love to hear more about your ideas!",
    time: "New",
    unreadCount: 1,
    contact: {
      initiator: "them",
      when: "Today",
      message: "I'd love to hear more about your ideas!",
      sentAt: "Today at 8:20",
    },
    contactState: "pending",
    messages: [],
  },
  {
    id: "p9w2k7f4",
    name: "Avery Taylor",
    kind: "person",
    initials: "AT",
    color: "lavender",
    status: "Active now",
    preview: "Say hello",
    time: "New",
    messages: [],
  },
];

function onPrototypeMessageKey(event: KeyboardEvent<HTMLDivElement>) {
  if (
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey ||
    !(event.target instanceof HTMLElement) ||
    !event.currentTarget.contains(event.target)
  )
    return;

  if (onMessageKey(event)) return;

  const message =
    event.currentTarget.querySelector<HTMLElement>("[data-nav-id]");
  const avatar = event.currentTarget.querySelector<HTMLElement>(
    ".person-avatar-button",
  );
  const target =
    event.key === "ArrowLeft" && event.target === message
      ? avatar
      : (event.key === "ArrowRight" || event.key === "Escape") &&
          event.target === avatar
        ? message
        : null;
  if (target) {
    event.preventDefault();
    target.focus();
  }
}

const avatarStyle = new Style(lorelei);
const avatarImages = new Map<string, string>();

function personAvatar(name: string, id?: string) {
  const person = prototypePeople.find((item) => item.id === id);
  const firstWithName =
    person && prototypePeople.find((item) => item.name === person.name);
  const seed =
    id && person && firstWithName?.id !== id ? id : name.split(" ")[0];
  let image = avatarImages.get(seed);
  if (!image) {
    image = new DiceBearAvatar(avatarStyle, { seed, size: 96 }).toDataUri();
    avatarImages.set(seed, image);
  }
  return image;
}

function statusColor(status: string) {
  return status === "Active now"
    ? "online"
    : status === "Offline"
      ? "offline"
      : "inactive";
}

function ChatAvatar({ chat, small = false }: { chat: Chat; small?: boolean }) {
  return chat.kind === "room" ? (
    <Avatar
      kind="room"
      color={chat.color}
      theme={chatRoomTheme(chat)}
      small={small}
    />
  ) : (
    <Avatar
      kind="person"
      color={chat.color}
      src={personAvatar(chat.name, chat.id)}
      presence={statusColor(chat.status)}
      small={small}
    />
  );
}

function newRoomChat(room: DiscoverRoom): Chat {
  return {
    id: room.id,
    name: roomFullName(room),
    kind: "room",
    initials: room.name.slice(0, 2).toUpperCase(),
    color: room.color,
    status: `${room.people} people here`,
    preview: `Maya: ${room.starter}`,
    time: "Now",
    messages: [
      {
        author: "Maya",
        authorId: "4g8m2x9c",
        text: room.starter,
        time: "Today",
        sentAt: "Today",
      },
    ],
  };
}

function newPersonChat(name: string, id: string): Chat {
  return {
    id,
    name,
    kind: "person",
    initials: name.slice(0, 2).toUpperCase(),
    color: "lavender",
    status: "Active now",
    preview: "No messages yet",
    time: "Now",
    messages: [],
  };
}

const prototypePeople = (() => {
  const people = new Map<string, { id: string; name: string }>();
  const entries = [
    ...initialChats.filter((chat) => chat.kind === "person"),
    ...Object.values(roomMembers)
      .flat()
      .filter((member) => !member.own),
  ];
  for (const { id, name } of entries) {
    const existing = people.get(id);
    if (existing && existing.name !== name) {
      throw new Error(`Duplicate prototype user ID: ${id}`);
    }
    people.set(id, { id, name });
  }
  return [...people.values()];
})();

function personById(id: string) {
  const person =
    prototypePeople.find((item) => item.id === id) ??
    roomMembers.lounge.find((member) => member.own && member.id === id);
  if (!person) throw new Error(`Unknown prototype user: ${id}`);
  return person;
}

function personLabel(id: string, name?: string) {
  const person = personById(id);
  const label = name ?? person.name;
  return prototypePeople.some(
    (item) => item.id !== id && item.name === person.name,
  )
    ? `${label} (${id})`
    : label;
}

function personAge(id: string) {
  return (
    Object.values(roomMembers)
      .flat()
      .find((member) => member.id === id)?.age ?? personProfiles[id]?.age
  );
}

function personLabelAmong(
  person: { id: string; name: string },
  people: { id: string; name: string }[],
  name = person.name,
) {
  const namesakes = people.filter((other) => other.name === person.name);
  if (namesakes.length < 2) return name;
  const duplicates = namesakes.filter((other) => other.id !== person.id);
  const age = personAge(person.id);
  return age !== undefined &&
    duplicates.every((other) => personAge(other.id) !== age)
    ? `${name} (${age})`
    : `${name} (${person.id})`;
}

const mentionIdentities = [
  ...prototypePeople,
  ...roomMembers.lounge.filter((person) => person.own),
].map((person) => ({ guestId: person.id, nickname: person.name }));

function mentionLabelForPeople(
  id: string,
  people?: { id: string; name: string }[],
) {
  return people ? personLabelAmong(personById(id), people) : personLabel(id);
}

function replyAuthorLabel(
  reply: ReplyTarget,
  people?: { id: string; name: string }[],
) {
  return people && reply.authorId
    ? personLabelAmong(personById(reply.authorId), people)
    : reply.author;
}

function ReplyQuote({
  reply,
  people,
}: {
  reply: ReplyTarget;
  people?: { id: string; name: string }[];
}) {
  return (
    <MessageQuote
      avatarSrc={personAvatar(reply.avatarName, reply.authorId)}
      author={replyAuthorLabel(reply, people)}
    >
      <MessageText
        text={reply.text}
        people={mentionIdentities}
        labelForPerson={(id) => mentionLabelForPeople(id, people)}
      />
    </MessageQuote>
  );
}

function initialChatNotifications(chat: Chat): ChatNotification[] {
  if (chat.kind === "room") return chat.notifications ?? [];
  const count = chat.unreadCount ?? 0;
  if (count === 0) return [];
  const messages = chat.messages
    .filter((message) => !message.own)
    .slice(-count);
  if (messages.length > 0) {
    return messages
      .map((message, index): ChatNotification => ({
        id: `message:${message.id ?? index}`,
        kind: "message",
        label: "New message",
        labelKey: "newMessage",
        when: message.sentAt,
        messageId: message.id,
      }))
      .reverse();
  }
  if (chat.contact?.initiator === "them") {
    return [
      {
        id: "contact-request",
        kind: "request",
        label: "Contact request",
        labelKey: "contactRequest",
        when: chat.contact.sentAt,
        messageId: "contact-request",
      },
    ];
  }
  return [];
}

function markChatRead(chat: Chat): Chat {
  if (
    !chat.unreadCount &&
    !chat.notifications?.some((notification) => !notification.read)
  ) {
    return chat;
  }
  return {
    ...chat,
    unreadCount: 0,
    notifications: chat.notifications?.map((notification) => ({
      ...notification,
      read: true,
    })),
  };
}

type PrototypeRoute =
  | { view: "rooms" }
  | { view: "chats" }
  | { view: "legal"; page: LegalPageName | "about" }
  | { view: "room"; id: string; people: boolean }
  | { view: "person"; id: string };

function readPrototypeRoute(path: string): PrototypeRoute {
  if (path === "/" || path === "/rooms") return { view: "rooms" };
  if (path === "/chats") return { view: "chats" };
  if (path === "/terms" || path === "/privacy" || path === "/about") {
    return {
      view: "legal",
      page:
        path === "/terms" ? "terms" : path === "/privacy" ? "privacy" : "about",
    };
  }

  const parts = path.split("/");
  if (parts[1] === "rooms" && (parts.length === 3 || parts.length === 4)) {
    const room = discoverRooms.find(
      (item) => encodeURIComponent(item.id) === parts[2],
    );
    if (room && (parts.length === 3 || parts[3] === "people")) {
      return { view: "room", id: room.id, people: parts.length === 4 };
    }
  }
  if (parts[1] === "messages" && parts.length === 3) {
    const person = prototypePeople.find(
      (item) => encodeURIComponent(item.id) === parts[2],
    );
    if (person) return { view: "person", id: person.id };
    const legacyMatches = prototypePeople.filter(
      (item) => encodeURIComponent(item.name) === parts[2],
    );
    if (legacyMatches.length === 1) {
      return { view: "person", id: legacyMatches[0].id };
    }
  }
  console.warn(`Unknown prototype URL: ${path}`);
  return { view: "rooms" };
}

function roomPath(id: string, people = false) {
  return `/rooms/${encodeURIComponent(id)}${people ? "/people" : ""}`;
}

function personPath(id: string) {
  return `/messages/${encodeURIComponent(id)}`;
}

function currentTimestamp() {
  return new Date().toISOString();
}

function relativeTime(timestamp: number, now: number, locale: string) {
  const t = prototypeI18n.getFixedT(locale, "prototype");
  const minutes = Math.floor(Math.max(0, now - timestamp) / 60_000);
  if (minutes < 1) return t("now");
  if (minutes < 60) return t("minutesAgo", { count: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return t("hoursAgo", { count: hours });
  const days = Math.floor(hours / 24);
  if (days < 7) return t("daysAgo", { count: days });
  return new Date(timestamp).toLocaleDateString(locale);
}

function localizedStatus(status: string, locale: string) {
  const t = prototypeI18n.getFixedT(locale, "prototype");
  if (status === "Active now") return t("activeNow");
  if (status === "Offline") return t("offline");
  if (status === "Active yesterday") return t("activeYesterday");
  const hours = /^Active (\d+) hours ago$/.exec(status);
  return hours ? t("activeHoursAgo", { count: Number(hours[1]) }) : status;
}

function localizedFixtureTime(time: string, locale: string): string {
  const t = prototypeI18n.getFixedT(locale, "prototype");
  if (/^\d{4}-\d{2}-\d{2}T/.test(time)) {
    return new Date(time).toLocaleString(locale, {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }
  const exact: Record<string, string> = {
    Today: t("today"),
    Yesterday: t("yesterday"),
    "Last week": t("lastWeek"),
    "Last month": t("lastMonth"),
    "Just now": t("justNow"),
  };
  if (time in exact) return exact[time];
  const at =
    /^(Today|Yesterday|Last week|Last month|\d+ days? ago) at (.+)$/.exec(time);
  if (at)
    return t("dateAt", {
      date: localizedFixtureTime(at[1], locale),
      time: at[2],
    });
  const days = /^(\d+) days? ago$/.exec(time);
  return days ? t("contactDaysAgo", { count: Number(days[1]) }) : time;
}

function localizedPreview(chat: Chat, locale: string) {
  const t = prototypeI18n.getFixedT(locale, "prototype");
  if (!chat.messages.length && chat.preview === "Say hello")
    return t("sayHelloShort");
  if (!chat.messages.length && chat.preview === "No messages yet")
    return t("noMessagesYet");
  if (chat.contactState === "declined" && chat.preview === "Request declined")
    return t("requestDeclinedPreview");
  const last = chat.messages[chat.messages.length - 1];
  if (last?.own && chat.preview === `You: ${last.text}`) {
    return t("yourMessagePreview", { message: last.text });
  }
  if (
    chat.contact?.initiator === "you" &&
    chat.preview === `You: ${chat.contact.message}`
  ) {
    return t("yourMessagePreview", { message: chat.contact.message });
  }
  return chat.preview;
}

function localizedSourceRoom(sourceRoom: string | undefined, locale: string) {
  const room = sourceRoom
    ? discoverRooms.find((item) => roomFullName(item) === sourceRoom)
    : undefined;
  return room ? localizedRoomFullName(room, locale) : sourceRoom;
}

function localizedEvent(event: ConversationEventData, locale: string) {
  return {
    ...event,
    sentAt: localizedFixtureTime(event.sentAt, locale),
    sourceRoom: localizedSourceRoom(event.sourceRoom, locale),
  };
}

type PrototypeSession = {
  signedIn: boolean;
  guestName: string | null;
  accountDisplayName: string;
};

const sessionKey = "winkly-prototype-session";

function readSession(): PrototypeSession {
  const loggedOut: PrototypeSession = {
    signedIn: false,
    guestName: null,
    accountDisplayName: "Alex",
  };
  const account = loadAccount();
  if (account)
    return {
      signedIn: true,
      guestName: null,
      accountDisplayName: account.nickname,
    };
  const moderator = loadModerator();
  if (moderator)
    return {
      signedIn: true,
      guestName: null,
      accountDisplayName: moderator.nickname,
    };
  try {
    const stored = sessionStorage.getItem(sessionKey);
    if (stored === null) return loggedOut;
    const value: unknown = JSON.parse(stored);
    if (
      typeof value === "object" &&
      value !== null &&
      "signedIn" in value &&
      typeof value.signedIn === "boolean" &&
      "guestName" in value &&
      (value.guestName === null ||
        (typeof value.guestName === "string" &&
          value.guestName.trim() !== "")) &&
      (value.signedIn || value.guestName === null) &&
      "accountDisplayName" in value &&
      typeof value.accountDisplayName === "string" &&
      value.accountDisplayName.trim() !== ""
    ) {
      return value.signedIn && value.guestName
        ? {
            signedIn: true,
            guestName: value.guestName,
            accountDisplayName: value.accountDisplayName,
          }
        : loggedOut;
    }
    console.error("Invalid saved chat session; restoring logged-out view.");
  } catch (error) {
    if (!(error instanceof SyntaxError) && !(error instanceof DOMException))
      throw error;
    console.error(
      "Unable to restore chat session; restoring logged-out view.",
      error,
    );
  }
  return loggedOut;
}

export function PrototypeApp({
  navigation = browserNavigation,
  initialSignedIn,
  persistSession = true,
}: {
  navigation?: PrototypeNavigation;
  initialSignedIn?: boolean;
  persistSession?: boolean;
}) {
  const { t, i18n } = useTranslation("prototype");
  const legalText = i18n.resolvedLanguage === "da" ? legalDa : legalEn;
  const [initialSession] = useState(() =>
    initialSignedIn === undefined
      ? readSession()
      : {
          signedIn: initialSignedIn,
          guestName: null,
          accountDisplayName: "Alex",
        },
  );
  const [signedIn, setSignedIn] = useState(initialSession.signedIn);
  const [guestName, setGuestName] = useState(initialSession.guestName);
  const [accountDisplayName, setAccountDisplayName] = useState(
    initialSession.accountDisplayName,
  );
  const [accountPicture, setAccountPicture] = useState(() =>
    persistSession && initialSignedIn === undefined
      ? loadAccount()?.picture
      : undefined,
  );
  const [accountToken, setAccountToken] = useState(() =>
    persistSession && initialSignedIn === undefined
      ? (loadAccount()?.token ?? loadModerator()?.token)
      : undefined,
  );
  const liveChat = useLiveChat(persistSession);
  const disconnectLive = liveChat.disconnect;
  const [liveRoomNames, setLiveRoomNames] = useState<Record<string, Room>>({});
  const [liveDrafts, setLiveDrafts] = useState<Record<string, string>>({});
  const [activeLiveRoom, setActiveLiveRoom] = useState<string | null>(null);
  const [pendingLiveRoom, setPendingLiveRoom] = useState<Room | null>(null);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [liveConnecting, setLiveConnecting] = useState(false);
  const liveAttemptRef = useRef(0);
  const [initialLiveRooms] = useState(() => {
    if (
      !persistSession ||
      initialSignedIn !== undefined ||
      !initialSession.signedIn
    )
      return null;
    const saved = loadSession();
    const token = loadAccount()?.token ?? loadModerator()?.token;
    if (
      !saved?.resume ||
      (initialSession.guestName
        ? saved.token || saved.nickname !== initialSession.guestName
        : !token || saved.token !== token)
    )
      return null;
    return loadLiveRooms(saved.resume.guestId);
  });
  const [restoringLiveRooms, setRestoringLiveRooms] = useState(
    initialLiveRooms !== null,
  );
  const [liveRestoreFailed, setLiveRestoreFailed] = useState(false);
  const liveAccountRef = useRef<{ nickname: string; token: string } | null>(
    null,
  );
  const [showMovements, setShowMovements] = useState(loadShowMovements);
  const notificationPreferences = useNotificationPreferences(accountToken);
  const liveClient = liveChat.client;
  const updateLiveBlockedIds = useCallback(
    (ids: string[] | null) => liveClient?.setBlockedIds(ids),
    [liveClient],
  );
  const joinSoundEnabled = notificationChannel(
    notificationPreferences.value,
    "joins",
  ).enabled;
  useEffect(() => {
    if (!joinSoundEnabled) return;
    const unlock = () => void prepareNotificationSound();
    window.addEventListener("pointerdown", unlock, true);
    window.addEventListener("keydown", unlock, true);
    return () => {
      window.removeEventListener("pointerdown", unlock, true);
      window.removeEventListener("keydown", unlock, true);
    };
  }, [joinSoundEnabled]);
  const accountAvatar = usePictureUri(accountPicture);
  useEffect(() => {
    if (!persistSession) return;
    try {
      sessionStorage.setItem(
        sessionKey,
        JSON.stringify({ signedIn, guestName, accountDisplayName }),
      );
    } catch (error) {
      if (!(error instanceof DOMException)) throw error;
      console.error(
        "Unable to save chat session; sign-in status will not survive reload.",
        error,
      );
    }
  }, [signedIn, guestName, accountDisplayName, persistSession]);
  useEffect(() => {
    if (!persistSession || initialSignedIn !== undefined) return;
    const account = loadAccount();
    const moderator = account ? null : loadModerator();
    if (!account && !moderator) return;
    let cancelled = false;
    if (account) {
      void fetchAccount(account.token)
        .then((session) => {
          if (cancelled || loadAccount()?.token !== account.token) return;
          const renewed = accountOf(session);
          saveAccount(renewed);
          setAccountDisplayName(renewed.nickname);
          setAccountPicture(renewed.picture);
          setAccountToken(renewed.token);
        })
        .catch((cause: unknown) => {
          if (
            !cancelled &&
            loadAccount()?.token === account.token &&
            cause instanceof AccountError &&
            cause.code === "invalid_token"
          ) {
            liveAttemptRef.current += 1;
            disconnectLive();
            clearLiveRooms();
            setRestoringLiveRooms(false);
            setLiveConnecting(false);
            clearAccount();
            clearSession();
            setSignedIn(false);
            setAccountPicture(undefined);
            setAccountToken(undefined);
            navigation.replace("/");
            setLegalPage(null);
            setShowRooms(true);
          } else if (!cancelled) {
            console.error("Unable to restore the account.", cause);
          }
        });
    } else if (moderator?.token) {
      const token = moderator.token;
      void fetchStaffSession(token)
        .then((staff) => {
          if (cancelled || loadModerator()?.token !== token) return;
          saveModerator({ nickname: staff.name, token });
          setAccountDisplayName(staff.name);
        })
        .catch((cause: unknown) => {
          if (
            !cancelled &&
            loadModerator()?.token === token &&
            cause instanceof AccountError &&
            cause.code === "invalid_token"
          ) {
            liveAttemptRef.current += 1;
            disconnectLive();
            clearLiveRooms();
            setRestoringLiveRooms(false);
            setLiveConnecting(false);
            clearSession();
            setSignedIn(false);
            setAccountToken(undefined);
            navigation.replace("/");
            setLegalPage(null);
            setShowRooms(true);
          } else if (!cancelled) {
            console.error("Unable to restore the staff session.", cause);
          }
        });
    }
    return () => {
      cancelled = true;
    };
  }, [persistSession, initialSignedIn, navigation, disconnectLive]);
  const [requestedRoute] = useState(() =>
    readPrototypeRoute(navigation.getPath()),
  );
  const [initialRoute] = useState<PrototypeRoute>(() =>
    !initialSession.signedIn && requestedRoute.view !== "legal"
      ? { view: "rooms" }
      : requestedRoute,
  );
  const [pendingRoom, setPendingRoom] = useState<DiscoverRoom | null>(() =>
    !initialSession.signedIn && requestedRoute.view === "room"
      ? (discoverRooms.find((room) => room.id === requestedRoute.id) ?? null)
      : null,
  );
  const [signInOpen, setSignInOpen] = useState<
    false | "options" | "login" | "signup"
  >(pendingRoom !== null ? "options" : false);
  useEffect(() => {
    if (
      !initialSession.signedIn &&
      requestedRoute.view !== "legal" &&
      requestedRoute.view !== "rooms"
    ) {
      navigation.replace("/");
    } else if (navigation.getPath() === "/rooms") {
      navigation.replace("/");
    }
  }, [initialSession.signedIn, requestedRoute, navigation]);
  const [now, setNow] = useState(() => Date.now());
  const [chats, setChats] = useState<Chat[]>(() => {
    const minutesAgo: Record<string, number> = {
      lounge: 2,
      creative: 180,
      "4g8m2x9c": 12,
      b6p3r8j1: 60,
      y5t9b3s6: 1440,
      h2c7z5m8: 120,
      e8r4p6w1: 1440,
      k3v6a9d2: 1,
    };
    const initial: Chat[] = initialChats.map((chat) => {
      const withIds: Chat = {
        ...chat,
        messages: chat.messages.map((message, index) => ({
          ...message,
          id: message.id ?? `${chat.id}-${index}`,
        })),
      };
      const prepared: Chat = {
        ...withIds,
        notifications: initialChatNotifications(withIds).slice(
          0,
          chat.kind === "room" ? 10 : 3,
        ),
        activityAt:
          minutesAgo[chat.id] === undefined
            ? undefined
            : now - minutesAgo[chat.id] * 60_000,
      };
      return (initialRoute.view === "person" || initialRoute.view === "room") &&
        chat.id === initialRoute.id
        ? markChatRead(prepared)
        : prepared;
    });
    if (
      initialRoute.view === "room" &&
      !initial.some((chat) => chat.id === initialRoute.id)
    ) {
      const room = discoverRooms.find((item) => item.id === initialRoute.id);
      if (room) initial.push(newRoomChat(room));
    }
    if (
      initialRoute.view === "person" &&
      !initial.some(
        (chat) => chat.kind === "person" && chat.id === initialRoute.id,
      )
    ) {
      const person = prototypePeople.find(
        (item) => item.id === initialRoute.id,
      );
      if (person) initial.push(newPersonChat(person.name, person.id));
    }
    return initial;
  });
  const [selectedId, setSelectedId] = useState(() => {
    if (initialRoute.view === "room") return initialRoute.id;
    if (initialRoute.view === "person") return initialRoute.id;
    return "lounge";
  });
  const [showRooms, setShowRooms] = useState(
    initialRoute.view !== "room" && initialRoute.view !== "person",
  );
  const [liveRoomsView, setLiveRoomsView] = useState(
    persistSession && initialSignedIn === undefined,
  );
  const [legalPage, setLegalPage] = useState<LegalPageName | "about" | null>(
    initialRoute.view === "legal" ? initialRoute.page : null,
  );
  const [filter, setFilter] = useState<Filter>("All");
  const [focusedChatId, setFocusedChatId] = useState<string | null>(null);
  const [focusedMemberId, setFocusedMemberId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [replyDrafts, setReplyDrafts] = useState<
    Record<string, ReplyTarget | undefined>
  >({});
  const [mobileChat, setMobileChat] = useState(initialRoute.view !== "chats");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileViewport, setMobileViewport] = useState(
    () => window.matchMedia("(max-width: 700px)").matches,
  );
  const [tabletViewport, setTabletViewport] = useState(
    () =>
      window.matchMedia("(min-width: 701px) and (max-width: 950px)").matches,
  );
  const [membersOpen, setMembersOpen] = useState(
    initialRoute.view === "room" && initialRoute.people,
  );
  const connectLive = liveChat.connect;
  useEffect(() => {
    if (!initialLiveRooms) return;
    const saved = loadSession();
    if (!saved?.resume || saved.resume.guestId !== initialLiveRooms.guestId) {
      setRestoringLiveRooms(false);
      setLiveRestoreFailed(true);
      setLiveError("connection_lost");
      return;
    }
    let cancelled = false;
    const attempt = ++liveAttemptRef.current;
    setLiveConnecting(true);
    const restore = async () => {
      let available: Room[];
      try {
        available = await fetchRooms();
      } catch (error) {
        if (!cancelled && attempt === liveAttemptRef.current) {
          console.error("Unable to load rooms for restoration.", error);
          setLiveError("connection");
          setLiveRestoreFailed(true);
          setLiveConnecting(false);
          setRestoringLiveRooms(false);
        }
        return;
      }
      if (cancelled || attempt !== liveAttemptRef.current) return;
      const rooms = available.map((room) =>
        localizeRoom(room, i18n.resolvedLanguage),
      );
      setLiveRoomNames(
        Object.fromEntries(rooms.map((room) => [room.slug, room])),
      );
      const result = await connectLive(saved.nickname, {
        token: saved.token,
        resume: saved.resume,
      });
      if (cancelled || attempt !== liveAttemptRef.current) return;
      if (!result.ok) {
        setLiveError(result.error);
        setLiveRestoreFailed(true);
      } else {
        for (const slug of initialLiveRooms.rooms) {
          const joined = await result.client.join(slug);
          if (cancelled || attempt !== liveAttemptRef.current) return;
          if (!joined.ok) {
            setLiveError(joined.error);
            setLiveRestoreFailed(true);
            setLiveConnecting(false);
            setRestoringLiveRooms(false);
            return;
          }
        }
        if (initialLiveRooms.active) {
          setActiveLiveRoom(initialLiveRooms.active);
          setMobileChat(true);
          setMembersOpen(!window.matchMedia("(max-width: 700px)").matches);
        }
      }
      if (!cancelled && attempt === liveAttemptRef.current) {
        setLiveConnecting(false);
        setRestoringLiveRooms(false);
      }
    };
    void restore();
    return () => {
      cancelled = true;
    };
  }, [connectLive, i18n, initialLiveRooms]);
  useEffect(() => {
    if (
      !persistSession ||
      restoringLiveRooms ||
      liveRestoreFailed ||
      liveChat.state?.status !== "connected" ||
      !liveChat.state.session
    )
      return;
    const saved = loadSession();
    if (saved?.resume?.guestId !== liveChat.state.session.guestId) return;
    const rooms = Object.values(liveChat.state.rooms)
      .filter((room) => room.joined)
      .map((room) => room.slug);
    saveLiveRooms({
      guestId: saved.resume.guestId,
      rooms,
      active:
        activeLiveRoom && rooms.includes(activeLiveRoom)
          ? activeLiveRoom
          : null,
    });
  }, [
    persistSession,
    restoringLiveRooms,
    liveRestoreFailed,
    liveChat.state,
    activeLiveRoom,
  ]);
  const [returnToRoom, setReturnToRoom] = useState<{
    personId: string;
    roomId: string;
    people: boolean;
  } | null>(null);
  const [selectedMemberCategories, setSelectedMemberCategories] =
    useState<MemberCategory[]>(allMemberCategories);
  // The upper slider value is offset by two years to keep the range separated.
  const [ageRange, setAgeRange] = useState<[number, number]>([18, 78]);
  const [showMessageSearch, setShowMessageSearch] = useState(false);
  const [messageQuery, setMessageQuery] = useState("");
  const [messageWindow, setMessageWindow] = useState<{
    chatId: string;
    start: number;
    end: number;
    targetId?: string;
  } | null>(null);
  const historyScrollRef = useRef<
    | { kind: "target"; id: string }
    | { kind: "page"; top: number; height: number; prepend: boolean }
    | null
  >(null);
  const [reactions, setReactions] = useState<Record<string, string[]>>({});
  const [favorites, setFavorites] = useState<string[]>(["4g8m2x9c"]);
  const [favoriteRooms, setFavoriteRooms] = useState<string[]>([]);
  const [favoriteOrder, setFavoriteOrder] = useState<string[]>([
    "person:4g8m2x9c",
  ]);
  const [mutedChats, setMutedChats] = useState<string[]>([]);
  const [removedChats, setRemovedChats] = useState<string[]>([]);
  const [expandedNotifications, setExpandedNotifications] = useState<string[]>(
    [],
  );
  const [blockedPeople, setBlockedPeople] = useState<string[]>(["b6p3r8j1"]);
  const [reports, setReports] = useState<Record<string, Report[]>>({
    e8r4p6w1: [{ scope: "person" }],
  });
  const reportedPeople = Object.keys(reports);
  const [profileId, setProfileId] = useState<string | null>(null);
  const [editingProfile, setEditingProfile] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [ownProfile, setOwnProfile] = useState<OwnProfile>(() => {
    const member = roomMembers.lounge.find((item) => item.own);
    if (!member) throw new Error("Missing own profile fixture");
    return {
      ...personProfiles.n7q2f6d4!,
      age: member.age,
      gender: member.gender,
    };
  });
  const [localImages, setLocalImages] = useState<string[]>([]);
  const [imageVersion, setImageVersion] = useState(0);
  const [imageStatus, setImageStatus] = useState<"loading" | "error" | "ready">(
    "loading",
  );
  async function refreshLocalImages() {
    const response = await fetch("/__prototype-images", { cache: "no-store" });
    if (!response.ok)
      throw new Error(`Image storage returned ${response.status}`);
    const value: unknown = await response.json();
    if (
      !Array.isArray(value) ||
      !value.every(
        (item) =>
          typeof item === "string" &&
          /^(avatar|generated|[1-5])\.webp$/.test(item),
      )
    ) {
      throw new Error("Invalid image storage response");
    }
    setLocalImages(value.sort());
    setImageVersion((current) => current + 1);
    setImageStatus("ready");
  }
  useEffect(() => {
    void refreshLocalImages().catch((error: unknown) => {
      console.error("Could not load local images:", error);
      setImageStatus("error");
    });
  }, []);
  const [reportId, setReportId] = useState<string | null>(null);
  const [reportDraft, setReportDraft] = useState<
    | ({
        personId: string;
        sourceChatId?: string;
        sourceMember?: boolean;
      } & Report)
    | null
  >(null);
  const messagesRef = useRef<HTMLElement>(null);
  const conversationRef = useRef<HTMLElement>(null);
  const composerRef = useRef<PrototypeMessageInputHandle>(null);
  const messageSearchRef = useRef<HTMLInputElement>(null);
  const messageSearchButtonRef = useRef<HTMLButtonElement>(null);
  const notificationButtonRef = useRef<HTMLButtonElement>(null);
  const membersToggleRef = useRef<HTMLButtonElement>(null);
  const membersSidebarRef = useRef<HTMLElement>(null);
  const focusMembersAfterOpen = useRef(false);
  const focusMembersAfterClose = useRef(false);
  const focusChatAfterMemberOpen = useRef(false);
  const chatSidebarRef = useRef<HTMLElement>(null);
  const focusChatsAfterOpen = useRef(false);
  const chatListRef = useRef<HTMLDivElement>(null);
  const memberListRef = useRef<HTMLDivElement>(null);
  const selected =
    chats.find((chat) => chat.id === selectedId) ?? initialChats[0];
  const autoHideSidebar =
    tabletViewport &&
    membersOpen &&
    ((!showRooms && selected.kind === "room") ||
      (showRooms && liveRoomsView && activeLiveRoom !== null));
  const sidebarHidden = mobileViewport
    ? mobileChat
    : sidebarCollapsed || autoHideSidebar;
  const profile =
    profileId === "n7q2f6d4"
      ? ownProfile
      : profileId
        ? personProfiles[profileId]
        : undefined;
  const profileName =
    profileId === "n7q2f6d4"
      ? accountDisplayName
      : profileId
        ? personById(profileId).name
        : null;
  const CountryFlag = profile
    ? getCountryFlag(getCountryCode(profile.country) ?? "")
    : undefined;
  const profileMember = profileId
    ? Object.values(roomMembers)
        .flat()
        .find((member) => member.id === profileId)
    : undefined;
  const profileAge =
    profileId === "n7q2f6d4"
      ? ownProfile.birthDate
        ? ageFromBirthDate(ownProfile.birthDate)
        : ownProfile.age
      : profileId
        ? personAge(profileId)
        : undefined;
  const profileGender =
    profileId === "n7q2f6d4"
      ? ownProfile.gender
      : (profileMember?.gender ??
        (profileId ? personProfiles[profileId]?.gender : undefined));
  const GenderIcon = profileGender
    ? memberCategoryIcons[profileGender]
    : undefined;
  const profileStatus = chats.find(
    (chat) => chat.kind === "person" && chat.id === profileId,
  )?.status;
  const localAvatar = localImages.includes("generated.webp")
    ? `/__prototype-images/generated.webp?v=${imageVersion}`
    : localImages.includes("avatar.webp")
      ? `/__prototype-images/avatar.webp?v=${imageVersion}`
      : undefined;
  const profileAvatar =
    profileId === "n7q2f6d4" && localAvatar
      ? localAvatar
      : profileName
        ? personAvatar(profileName, profileId ?? undefined)
        : undefined;
  const profileStatusLabel = profileStatus
    ? localizedStatus(profileStatus, i18n.language)
    : undefined;
  const profilePresence = profileStatus
    ? statusColor(profileStatus)
    : undefined;
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    if (initialRoute.view === "person") {
      const path = personPath(initialRoute.id);
      if (navigation.getPath() !== path) {
        navigation.replace(path);
      }
    }
  }, [initialRoute, navigation]);
  useEffect(() => {
    function onPopState() {
      const route = readPrototypeRoute(navigation.getPath());
      if (!signedIn && (route.view === "room" || route.view === "person")) {
        navigation.replace("/");
        setShowRooms(true);
        setLegalPage(null);
        setMobileChat(true);
        setMembersOpen(false);
        if (route.view === "room") {
          setPendingRoom(
            discoverRooms.find((room) => room.id === route.id) ?? null,
          );
          setSignInOpen("options");
        }
        return;
      }
      if (
        route.view === "person" &&
        navigation.getPath() !== personPath(route.id)
      ) {
        navigation.replace(personPath(route.id));
      }
      setMobileChat(route.view !== "chats");
      setLegalPage(route.view === "legal" ? route.page : null);
      setShowMessageSearch(false);
      setMessageQuery("");
      setMessageWindow(null);
      if (route.view === "chats") {
        setSidebarCollapsed(false);
        setMembersOpen(false);
        return;
      }
      if (route.view === "rooms" || route.view === "legal") {
        if (navigation.getPath() === "/rooms") {
          navigation.replace("/");
        }
        setShowRooms(true);
        setMembersOpen(false);
        if (route.view === "rooms" && liveRoomsView) setActiveLiveRoom(null);
        return;
      }
      let chat =
        route.view === "room"
          ? chats.find((item) => item.kind === "room" && item.id === route.id)
          : chats.find(
              (item) => item.kind === "person" && item.id === route.id,
            );
      if (!chat) {
        if (route.view === "room") {
          const room = discoverRooms.find((item) => item.id === route.id);
          if (!room) return;
          chat = newRoomChat(room);
        } else {
          const person = prototypePeople.find((item) => item.id === route.id);
          if (!person) return;
          chat = newPersonChat(person.name, person.id);
        }
        const newChat = chat;
        setChats((current) => [...current, newChat]);
      } else {
        const chatId = chat.id;
        setChats((current) =>
          current.map((item) =>
            item.id === chatId ? markChatRead(item) : item,
          ),
        );
      }
      setSelectedId(chat.id);
      setShowRooms(false);
      setMembersOpen(route.view === "room" && route.people);
    }
    return navigation.subscribe(onPopState);
  }, [chats, signedIn, navigation, liveRoomsView]);
  useEffect(() => {
    const mobile = window.matchMedia("(max-width: 700px)");
    const tablet = window.matchMedia(
      "(min-width: 701px) and (max-width: 950px)",
    );
    const updateMobile = () => {
      setMobileViewport(mobile.matches);
      if (
        mobile.matches &&
        membersOpen &&
        !showRooms &&
        selected.kind === "room"
      ) {
        focusMembersAfterClose.current =
          membersSidebarRef.current?.contains(document.activeElement) ?? false;
        setMembersOpen(false);
        navigation.replace(roomPath(selected.id));
      }
    };
    const updateTablet = () => setTabletViewport(tablet.matches);
    mobile.addEventListener("change", updateMobile);
    tablet.addEventListener("change", updateTablet);
    return () => {
      mobile.removeEventListener("change", updateMobile);
      tablet.removeEventListener("change", updateTablet);
    };
  }, [membersOpen, showRooms, selected.kind, selected.id, navigation]);
  useLayoutEffect(() => {
    if (showRooms || legalPage) return;
    const request = historyScrollRef.current;
    if (request?.kind !== "page") {
      const frame = requestAnimationFrame(() => {
        const container = messagesRef.current;
        if (!container) return;
        if (request?.kind === "target") {
          const target = container.querySelector<HTMLElement>(
            `[data-message-id="${request.id}"]`,
          );
          if (!target) {
            console.error(`Notification message not rendered: ${request.id}`);
            return;
          }
          container.scrollTop +=
            target.getBoundingClientRect().top -
            container.getBoundingClientRect().top -
            (container.clientHeight - target.offsetHeight) / 2;
        } else {
          container.scrollTop = container.scrollHeight;
        }
        historyScrollRef.current = null;
      });
      return () => cancelAnimationFrame(frame);
    }
    const container = messagesRef.current;
    if (!container) return;
    historyScrollRef.current = null;
    container.scrollTop =
      request.top +
      (request.prepend ? container.scrollHeight - request.height : 0);
    return;
  }, [
    selectedId,
    selected.messages.length,
    selected.events?.length,
    mobileChat,
    messageWindow,
    showRooms,
    legalPage,
  ]);
  useLayoutEffect(() => {
    if (showMessageSearch) messageSearchRef.current?.focus();
  }, [showMessageSearch]);
  useLayoutEffect(() => {
    if (sidebarHidden || !focusChatsAfterOpen.current) return;
    focusChatsAfterOpen.current = false;
    chatSidebarRef.current
      ?.querySelector<HTMLButtonElement>("button:not(:disabled)")
      ?.focus({ preventScroll: true });
  }, [sidebarHidden]);
  useLayoutEffect(() => {
    if (!membersOpen && focusMembersAfterClose.current) {
      focusMembersAfterClose.current = false;
      membersToggleRef.current?.focus({ preventScroll: true });
    }
    if (!membersOpen || !focusMembersAfterOpen.current) return;
    focusMembersAfterOpen.current = false;
    membersSidebarRef.current
      ?.querySelector<HTMLButtonElement>("button:not(:disabled)")
      ?.focus({ preventScroll: true });
  }, [membersOpen]);
  useLayoutEffect(() => {
    if (!focusChatAfterMemberOpen.current || membersOpen) return;
    focusChatAfterMemberOpen.current = false;
    const row = Array.from(
      chatListRef.current?.querySelectorAll<HTMLElement>(".chat-list-item") ??
        [],
    )
      .find((item) => item.dataset.chatId === selectedId)
      ?.querySelector<HTMLElement>(".chat-row");
    const header = conversationRef.current?.querySelector<HTMLElement>(
      ".conversation-header .person-avatar-button",
    );
    (row?.getClientRects().length && !row.closest("[inert]")
      ? row
      : header
    )?.focus();
  }, [selectedId, membersOpen]);
  const normalizedMessageQuery = messageQuery.trim().toLowerCase();
  const chatWindow =
    messageWindow?.chatId === selected.id ? messageWindow : null;
  const historyStart =
    selected.kind === "room"
      ? (chatWindow?.start ?? Math.max(0, selected.messages.length - 50))
      : 0;
  const historyEnd = chatWindow?.end ?? selected.messages.length;
  const requestMessage: Message | undefined = selected.contact && {
    id: "contact-request",
    author:
      selected.contact.initiator === "you"
        ? "Alex"
        : selected.name.split(" ")[0],
    text: selected.contact.message,
    own: selected.contact.initiator === "you",
    time: selected.contact.when,
    sentAt: selected.contact.sentAt,
  };
  const visibleMessages = normalizedMessageQuery
    ? [
        ...(requestMessage ? [requestMessage] : []),
        ...selected.messages,
      ].filter((message) =>
        message.text.toLowerCase().includes(normalizedMessageQuery),
      )
    : selected.messages.slice(historyStart, historyEnd);
  const messageKeys = visibleMessages.map((message) => {
    const index = selected.messages.indexOf(message);
    return `${selected.id}:${message.id ?? (index < 0 ? "request" : index)}`;
  });
  const messageNavigation = useRowNavigation(messageKeys);
  const events = selected.kind === "person" ? (selected.events ?? []) : [];
  const chatReported =
    selected.kind === "person" && reportedPeople.includes(selected.id);
  const chatBlocked =
    selected.kind === "person" && blockedPeople.includes(selected.id);
  const blockedByPerson =
    selected.kind === "person" &&
    events
      .slice()
      .reverse()
      .find(
        (event) => event.kind === "blocked-by" || event.kind === "unblocked-by",
      )?.kind === "blocked-by";
  const chatReadOnly = chatBlocked || chatReported || blockedByPerson;
  const pendingRequest =
    selected.kind === "person" && selected.contactState === "pending";
  const declinedRequest =
    selected.kind === "person" && selected.contactState === "declined";
  const needsIntroduction =
    selected.kind === "person" &&
    !selected.contact &&
    selected.contactState !== "accepted";
  const [selectedRoomCategory] =
    selected.kind === "room" ? selected.name.split(" · ", 2) : [];
  const roomPeople =
    selected.kind === "room"
      ? (roomMembers[selected.id] ?? roomMembers.lounge)
      : undefined;
  const members =
    roomPeople?.filter(
      (member) =>
        !member.own &&
        !blockedPeople.includes(member.id) &&
        !reportedPeople.includes(member.id),
    ) ?? [];
  const visibleMembers = members
    .filter(
      (member) =>
        selectedMemberCategories.includes(
          member.moderator ? "Moderators" : member.gender,
        ) &&
        member.age >= ageRange[0] &&
        member.age <= ageRange[1] + 2,
    )
    .sort((a, b) =>
      a.name.localeCompare(b.name, "da", { sensitivity: "base" }),
    );
  const memberStopId = visibleMembers.some(
    (member) => member.id === focusedMemberId,
  )
    ? focusedMemberId
    : visibleMembers[0]?.id;
  const favoriteUnjoinedRooms =
    filter === "All" || filter === "Favorites"
      ? discoverRooms
          .filter(
            (room) =>
              favoriteRooms.includes(room.id) &&
              !chats.some((chat) => chat.id === room.id),
          )
          .map(newRoomChat)
      : [];
  function isFavorite(chat: Chat) {
    return chat.kind === "person"
      ? favorites.includes(chat.id)
      : favoriteRooms.includes(chat.id);
  }
  function favoriteKey(chat: Chat) {
    return chat.kind === "person" ? `person:${chat.id}` : `room:${chat.id}`;
  }
  function chatSection(chat: Chat) {
    return isFavorite(chat)
      ? "Favorites"
      : chat.kind === "person"
        ? "Messages"
        : "Rooms";
  }
  const notificationGroups = chats
    .map((chat) => ({ chat, items: chat.notifications ?? [] }))
    .filter(
      ({ chat, items }) =>
        items.length > 0 &&
        !notificationsOff(chat.id) &&
        (!removedChats.includes(chat.id) || isFavorite(chat)),
    )
    .sort((a, b) => (b.chat.activityAt ?? 0) - (a.chat.activityAt ?? 0));
  const notificationCount = notificationGroups.reduce(
    (total, group) =>
      total + group.items.filter((notification) => !notification.read).length,
    0,
  );
  function hasUnreadRoomNotification(chat: Chat) {
    return (
      chat.kind === "room" &&
      !notificationsOff(chat.id) &&
      (chat.notifications?.some((notification) => !notification.read) ?? false)
    );
  }
  const visibleChats = [...chats, ...favoriteUnjoinedRooms]
    .filter((chat) => {
      const blocked =
        chat.kind === "person" &&
        (blockedPeople.includes(chat.id) || reportedPeople.includes(chat.id));
      const hasInteraction =
        chat.kind === "room" ||
        isFavorite(chat) ||
        blocked ||
        Boolean(chat.contact) ||
        chat.contactState !== undefined ||
        chat.messages.length > 0 ||
        (chat.events?.length ?? 0) > 0 ||
        (chat.notifications?.length ?? 0) > 0;
      const matchesFilter =
        filter === "Blocked & reported"
          ? blocked
          : !blocked &&
            ((filter === "All" &&
              (!removedChats.includes(chat.id) || isFavorite(chat))) ||
              (filter === "Unread" &&
                ((chat.kind === "person" && (chat.unreadCount ?? 0) > 0) ||
                  hasUnreadRoomNotification(chat))) ||
              (filter === "Rooms" && chat.kind === "room") ||
              (filter === "People" && chat.kind === "person") ||
              (filter === "Favorites" && isFavorite(chat)));
      return (
        hasInteraction &&
        matchesFilter &&
        (chat.kind === "room"
          ? localizedRoomFullName(roomForChat(chat.id), i18n.language)
          : chat.name
        )
          .toLocaleLowerCase(i18n.language)
          .includes(query.trim().toLocaleLowerCase(i18n.language))
      );
    })
    .sort((a, b) => {
      if (filter === "All") {
        const sections = ["Favorites", "Messages", "Rooms"];
        const sectionDifference =
          sections.indexOf(chatSection(a)) - sections.indexOf(chatSection(b));
        if (sectionDifference) return sectionDifference;
      }
      if (
        (filter === "All" || filter === "Favorites") &&
        isFavorite(a) &&
        isFavorite(b)
      ) {
        return (
          favoriteOrder.indexOf(favoriteKey(a)) -
          favoriteOrder.indexOf(favoriteKey(b))
        );
      }
      return (b.activityAt ?? 0) - (a.activityAt ?? 0);
    });
  const visibleChatPeople = visibleChats.filter(
    (chat) => chat.kind === "person",
  );
  const selectedLabel =
    selected.kind === "person"
      ? personLabelAmong(selected, [
          ...visibleChatPeople.filter((chat) => chat.id !== selected.id),
          selected,
        ])
      : localizedRoomFullName(roomForChat(selected.id), i18n.language);
  const chatStopId = visibleChats.some((chat) => chat.id === focusedChatId)
    ? focusedChatId
    : (visibleChats.find((chat) => chat.id === selectedId)?.id ??
      visibleChats[0]?.id);

  function openChat(id: string, newChat?: Chat, roomPeople = membersOpen) {
    const chat = chats.find((item) => item.id === id) ?? newChat;
    if (!chat) {
      console.error(`Unknown chat: ${id}`);
      return;
    }
    navigation.push(
      chat.kind === "room"
        ? roomPath(chat.id, roomPeople)
        : personPath(chat.id),
    );
    setSelectedId(id);
    setLegalPage(null);
    setReturnToRoom(null);
    if (chat.kind === "room") setMembersOpen(roomPeople);
    setShowRooms(false);
    setMobileChat(true);
    setShowMessageSearch(false);
    setMessageQuery("");
    setMessageWindow(null);
    historyScrollRef.current = null;
    setChats((current) =>
      current.map((chat) => (chat.id === id ? markChatRead(chat) : chat)),
    );
  }

  function openNotification(chat: Chat, notification: ChatNotification) {
    const index = chat.messages.findIndex(
      (message) => message.id === notification.messageId,
    );
    openChat(chat.id);
    if (
      (index >= 0 || notification.messageId === "contact-request") &&
      notification.messageId
    ) {
      const start =
        chat.kind === "room"
          ? Math.max(0, Math.min(index - 25, chat.messages.length - 50))
          : 0;
      setMessageWindow({
        chatId: chat.id,
        start,
        end:
          chat.kind === "room"
            ? Math.min(chat.messages.length, start + 50)
            : chat.messages.length,
        targetId: notification.messageId,
      });
      historyScrollRef.current = {
        kind: "target",
        id: notification.messageId,
      };
    }
  }

  function dismissNotification(chatId: string, notificationId: string) {
    notificationButtonRef.current?.focus();
    setChats((current) =>
      current.map((chat) => {
        if (chat.id !== chatId) return chat;
        const notification = chat.notifications?.find(
          (item) => item.id === notificationId,
        );
        const notifications = chat.notifications?.filter(
          (item) => item.id !== notificationId,
        );
        return {
          ...chat,
          unreadCount:
            chat.kind === "person" &&
            notification &&
            !notification.read &&
            (notification.kind === "message" || notification.kind === "request")
              ? notifications?.filter(
                  (item) =>
                    !item.read &&
                    (item.kind === "message" || item.kind === "request"),
                ).length
              : chat.unreadCount,
          notifications,
        };
      }),
    );
  }

  function loadHistory(direction: "older" | "newer") {
    const viewport = messagesRef.current;
    if (!viewport) return;
    historyScrollRef.current = {
      kind: "page",
      top: viewport.scrollTop,
      height: viewport.scrollHeight,
      prepend: direction === "older",
    };
    setMessageWindow({
      chatId: selected.id,
      start:
        direction === "older" ? Math.max(0, historyStart - 50) : historyStart,
      end:
        direction === "newer"
          ? Math.min(selected.messages.length, historyEnd + 50)
          : historyEnd,
      targetId: chatWindow?.targetId,
    });
  }

  function openRoom(room: DiscoverRoom) {
    if (!signedIn) {
      setPendingRoom(room);
      setSignInOpen("options");
      return;
    }
    enterRoom(room);
  }

  async function openLiveRoom(room: Room) {
    if (liveConnecting) return;
    setLiveRestoreFailed(false);
    const attempt = ++liveAttemptRef.current;
    setLiveError(null);
    setLiveRoomNames((current) => ({ ...current, [room.slug]: room }));
    let client = liveChat.client;
    if (
      client &&
      (liveChat.state?.status === "connecting" ||
        liveChat.state?.status === "reconnecting")
    ) {
      setLiveError("connection_lost");
      return;
    }
    if (!client || liveChat.state?.status !== "connected") {
      const saved = persistSession ? loadSession() : null;
      const nickname = guestName ?? accountDisplayName;
      const token = accountToken;
      const resume = saved?.nickname === nickname ? saved.resume : undefined;
      if (!signedIn || (!token && !resume)) {
        setPendingLiveRoom(room);
        setSignInOpen("options");
        return;
      }
      setLiveConnecting(true);
      const result = await liveChat.connect(nickname, { token, resume });
      if (attempt !== liveAttemptRef.current) return;
      setLiveConnecting(false);
      if (!result.ok) {
        setLiveError(result.error);
        return;
      }
      client = result.client;
      if (persistSession)
        saveSession({
          nickname,
          ...(token ? { token } : {}),
          guestIds: [
            ...new Set([...(saved?.guestIds ?? []), result.session.guestId]),
          ],
          ...(result.session.resumeSecret
            ? {
                resume: {
                  guestId: result.session.guestId,
                  secret: result.session.resumeSecret,
                },
              }
            : {}),
        });
    }
    const result = await client.join(room.slug);
    if (attempt !== liveAttemptRef.current) return;
    if (!result.ok) {
      setLiveError(result.error);
      return;
    }
    setActiveLiveRoom(room.slug);
    setMobileChat(true);
    setMembersOpen(!mobileViewport);
  }

  function enterRoom(room: DiscoverRoom) {
    const newChat = newRoomChat(room);
    if (!chats.some((chat) => chat.id === room.id)) {
      setChats((current) => [...current, newChat]);
    }
    openChat(room.id, newChat);
  }

  function openRooms() {
    navigation.push("/");
    setLegalPage(null);
    setShowRooms(true);
    setMobileChat(true);
    setMembersOpen(false);
    setActiveLiveRoom(null);
  }

  function signOut() {
    liveAttemptRef.current += 1;
    liveChat.disconnect();
    setLiveConnecting(false);
    setRestoringLiveRooms(false);
    setLiveRestoreFailed(false);
    setActiveLiveRoom(null);
    setLiveRoomNames({});
    setLiveDrafts({});
    setLiveError(null);
    if (persistSession) {
      clearLiveRooms();
      clearAccount();
      clearSession();
    }
    setSignedIn(false);
    setGuestName(null);
    setAccountPicture(undefined);
    setAccountToken(undefined);
    setPendingRoom(null);
    setPendingLiveRoom(null);
    setSidebarCollapsed(false);
    setProfileId(null);
    openRooms();
  }

  useEffect(() => {
    if (!persistSession || !signedIn || guestName) return;
    return onSignedOutElsewhere(signOut);
    // The listener must follow the current identity and navigation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [persistSession, signedIn, guestName, navigation]);

  function openLegalPage(page: LegalPageName | "about") {
    navigation.push(`/${page}`);
    setLegalPage(page);
    setShowRooms(true);
    setMobileChat(true);
    setMembersOpen(false);
  }

  function toggleFavoriteRoom(id: string) {
    const key = `room:${id}`;
    setFavoriteRooms((current) =>
      current.includes(id)
        ? current.filter((roomId) => roomId !== id)
        : [...current, id],
    );
    setFavoriteOrder((current) =>
      current.includes(key)
        ? current.filter((item) => item !== key)
        : [...current, key],
    );
  }

  function removeFavoritePerson(id: string) {
    setFavorites((current) => current.filter((item) => item !== id));
    setFavoriteOrder((current) =>
      current.filter((item) => item !== `person:${id}`),
    );
  }

  function openPersonChat(personId: string) {
    const person = personById(personId);
    const origin =
      selected.kind === "room"
        ? { personId, roomId: selected.id, people: membersOpen }
        : null;
    setMembersOpen(false);
    const existing = chats.find(
      (chat) => chat.kind === "person" && chat.id === person.id,
    );
    if (existing) {
      openChat(existing.id);
      setReturnToRoom(origin);
      return;
    }
    const chat = newPersonChat(person.name, person.id);
    setChats((current) => [...current, chat]);
    openChat(person.id, chat);
    setReturnToRoom(origin);
  }

  function respondToRequest(accept: boolean) {
    setChats((current) =>
      current.map((chat) =>
        chat.id === selectedId
          ? {
              ...chat,
              contact: accept ? chat.contact : undefined,
              contactState: accept ? "accepted" : "declined",
              preview: accept ? chat.preview : "Request declined",
            }
          : chat,
      ),
    );
  }

  function closeMessageSearch() {
    setShowMessageSearch(false);
    setMessageQuery("");
    requestAnimationFrame(() => messageSearchButtonRef.current?.focus());
  }

  function toggleReaction(messageKey: string, emoji: string) {
    setReactions((current) => {
      const selectedReactions = current[messageKey] ?? [];
      return {
        ...current,
        [messageKey]: selectedReactions.includes(emoji)
          ? selectedReactions.filter((reaction) => reaction !== emoji)
          : [...selectedReactions, emoji],
      };
    });
  }

  function appendChatEvent(
    personId: string,
    kind: ChatEvent["kind"],
    messageText?: string,
    sourceRoom?: string,
  ) {
    const sentAt = currentTimestamp();
    const person = personById(personId);
    setChats((current) => {
      const event = { kind, sentAt, messageText, sourceRoom };
      if (
        !current.some((chat) => chat.kind === "person" && chat.id === person.id)
      ) {
        return [
          ...current,
          {
            ...newPersonChat(person.name, person.id),
            events: [{ ...event, afterMessage: 0 }],
          },
        ];
      }
      return current.map((chat) =>
        chat.kind === "person" && chat.id === person.id
          ? {
              ...chat,
              events: [
                ...(chat.events ?? []),
                {
                  ...event,
                  afterMessage: chat.messages.length,
                },
              ],
            }
          : chat,
      );
    });
  }

  function restoreChatFocusAfterRemoval(chatId: string) {
    const list = chatListRef.current;
    const rows = Array.from(
      list?.querySelectorAll<HTMLElement>(".chat-list-item") ?? [],
    );
    const index = rows.findIndex((row) => row.dataset.chatId === chatId);
    if (index < 0) return;
    const row = rows[index];
    const next = rows[index + 1]?.querySelector<HTMLElement>(".chat-row");
    const previous = rows[index - 1]?.querySelector<HTMLElement>(".chat-row");
    const filterButton = list
      ?.closest(".sidebar")
      ?.querySelector<HTMLElement>('.filters button[aria-pressed="true"]');
    requestAnimationFrame(() => {
      if (row.isConnected || document.activeElement !== document.body) return;
      const target = [next, previous, filterButton].find(
        (element) => element?.isConnected,
      );
      target?.focus();
    });
  }

  function restoreMemberFocusAfterRemoval(personId: string) {
    const rows = Array.from(
      memberListRef.current?.querySelectorAll<HTMLElement>(".chat-list-item") ??
        [],
    );
    const index = rows.findIndex((row) => row.dataset.memberId === personId);
    if (index < 0) return;
    const row = rows[index];
    const next = rows[index + 1]?.querySelector<HTMLElement>(".chat-row");
    const previous = rows[index - 1]?.querySelector<HTMLElement>(".chat-row");
    requestAnimationFrame(() => {
      if (row.isConnected || document.activeElement !== document.body) return;
      const target = [
        next,
        previous,
        membersToggleRef.current?.getClientRects().length
          ? membersToggleRef.current
          : null,
        membersSidebarRef.current?.querySelector<HTMLElement>(
          "button:not(:disabled)",
        ),
      ].find((element) => element?.isConnected);
      target?.focus();
    });
  }

  function changeBlocked(
    personId: string,
    blocked: boolean,
    sourceRoom?: string,
  ) {
    appendChatEvent(
      personId,
      blocked ? "blocked" : "unblocked",
      undefined,
      sourceRoom,
    );
    setBlockedPeople((current) =>
      blocked
        ? [...current, personId]
        : current.filter((id) => id !== personId),
    );
    if (blocked) {
      removeFavoritePerson(personId);
    }
  }

  function removeChatHandler(chatId: string) {
    if (
      favorites.includes(chatId) ||
      favoriteRooms.includes(chatId) ||
      blockedPeople.includes(chatId) ||
      reportedPeople.includes(chatId)
    ) {
      return undefined;
    }
    return (event: MouseEvent<HTMLButtonElement>) => {
      if (event.detail === 0 && filter === "All") {
        restoreChatFocusAfterRemoval(chatId);
      }
      setRemovedChats((current) =>
        current.includes(chatId) ? current : [...current, chatId],
      );
    };
  }

  function notificationsOff(chatId: string) {
    return (
      mutedChats.includes(chatId) ||
      blockedPeople.includes(chatId) ||
      reportedPeople.includes(chatId)
    );
  }

  function toggleNotifications(chatId: string) {
    setMutedChats((current) =>
      current.includes(chatId)
        ? current.filter((id) => id !== chatId)
        : [...current, chatId],
    );
  }

  function personActions(
    personId: string,
    content: ReactNode,
    options?: {
      sourceRoom?: string;
      listButton?: boolean;
      chatId?: string;
      tabIndex?: number;
      sourceMember?: boolean;
      iconButton?: boolean;
      alignEnd?: boolean;
      name?: string;
    },
  ) {
    const person = personById(personId);
    const reported = reportedPeople.includes(personId);
    const blocked = blockedPeople.includes(personId) || reported;
    const favorite = favorites.includes(personId);
    const sourceRoom = options?.sourceRoom;
    const hasChat = chats.some(
      (chat) => chat.kind === "person" && chat.id === personId,
    );

    return (
      <PersonActionMenu
        name={options?.name ?? personLabel(personId)}
        content={content}
        listButton={options?.listButton}
        alignEnd={
          options?.alignEnd ?? (options?.listButton && Boolean(sourceRoom))
        }
        tabIndex={options?.tabIndex}
        iconButton={options?.iconButton}
        favorite={favorite}
        blocked={blocked}
        reported={reported}
        notificationsOff={notificationsOff(personId)}
        onProfile={() => setProfileId(personId)}
        onFavorite={(event) => {
          if (
            event.detail === 0 &&
            options?.chatId &&
            (filter === "Favorites" || filter === "All") &&
            favorite
          ) {
            restoreChatFocusAfterRemoval(options.chatId);
          }
          if (!favorite) {
            setChats((current) =>
              current.some(
                (chat) => chat.kind === "person" && chat.id === person.id,
              )
                ? current
                : [...current, newPersonChat(person.name, person.id)],
            );
          }
          setFavorites((current) =>
            favorite
              ? current.filter((id) => id !== personId)
              : [...current, personId],
          );
          setFavoriteOrder((current) =>
            favorite
              ? current.filter((item) => item !== `person:${personId}`)
              : [...current, `person:${personId}`],
          );
        }}
        onToggleNotifications={() => toggleNotifications(personId)}
        onRemove={hasChat ? removeChatHandler(personId) : undefined}
        onViewReport={() => setReportId(personId)}
        onBlock={(event) => {
          if (event.detail === 0 && options?.chatId) {
            restoreChatFocusAfterRemoval(options.chatId);
          }
          if (options?.sourceMember) {
            restoreMemberFocusAfterRemoval(personId);
          }
          changeBlocked(personId, !blocked, sourceRoom);
        }}
        onReport={() =>
          setReportDraft({
            personId,
            scope: "person",
            sourceRoom,
            sourceChatId: options?.chatId,
            sourceMember: options?.sourceMember,
          })
        }
      />
    );
  }

  function fitMessageActions(event: SyntheticEvent<HTMLDivElement>) {
    const actions =
      event.currentTarget.querySelector<HTMLElement>(".message-actions");
    const viewport = messagesRef.current;
    if (!actions || !viewport) return;

    actions.style.transform = "";
    const bounds = viewport.getBoundingClientRect();
    const rect = actions.getBoundingClientRect();
    const shift =
      Math.max(0, bounds.left + 8 - rect.left) +
      Math.min(0, bounds.right - 8 - rect.right);
    if (shift) actions.style.transform = `translateX(${shift}px)`;
  }

  function insertEmoji(emoji: string) {
    composerRef.current?.insertEmoji(emoji);
  }

  function insertAttachment(type: "gif" | "youtube", url: string) {
    composerRef.current?.insertAttachment(type, url);
  }

  function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = (drafts[selectedId] ?? "").trim();
    if (!text || chatReadOnly || pendingRequest || declinedRequest) return;
    setRemovedChats((current) =>
      current.filter((chatId) => chatId !== selectedId),
    );
    const sentAt = currentTimestamp();
    const activityAt = Date.now();
    setNow(activityAt);
    setShowMessageSearch(false);
    setMessageQuery("");
    setMessageWindow(null);
    const newMessage: Message = {
      id: crypto.randomUUID(),
      author: "Alex",
      text,
      own: true,
      sentAt,
      replyTo: replyDrafts[selectedId],
    };
    setChats((current) =>
      current.map((chat): Chat => {
        if (chat.id !== selectedId) return chat;
        const messages =
          chat.kind === "room"
            ? [...chat.messages, newMessage].slice(-500)
            : !chat.contact && chat.contactState !== "accepted"
              ? chat.messages
              : [...chat.messages, newMessage];
        return {
          ...chat,
          notifications:
            chat.kind === "room"
              ? chat.notifications?.filter(
                  (notification) =>
                    !notification.messageId ||
                    messages.some(
                      (message) => message.id === notification.messageId,
                    ),
                )
              : chat.notifications,
          contact:
            chat.kind === "person" &&
            !chat.contact &&
            chat.contactState !== "accepted"
              ? {
                  initiator: "you",
                  when: "Just now",
                  message: text,
                  sentAt,
                }
              : chat.contact,
          contactState:
            chat.kind === "person" &&
            !chat.contact &&
            chat.contactState !== "accepted"
              ? "pending"
              : chat.contactState,
          preview: `You: ${text}`,
          time: "Now",
          activityAt,
          messages,
        };
      }),
    );
    setDrafts((current) => ({ ...current, [selectedId]: "" }));
    setReplyDrafts((current) => ({ ...current, [selectedId]: undefined }));
  }

  return (
    <AppShell signedIn={signedIn}>
      <SiteHeader
        signedIn={signedIn}
        sidebarHidden={sidebarHidden}
        onToggleSidebar={() => {
          focusChatsAfterOpen.current = sidebarHidden;
          if (mobileViewport) {
            navigation.push(
              mobileChat
                ? "/chats"
                : legalPage
                  ? `/${legalPage}`
                  : showRooms
                    ? "/"
                    : selected.kind === "room"
                      ? roomPath(selected.id)
                      : personPath(selected.id),
            );
            setMobileChat(!mobileChat);
            setMembersOpen(false);
            return;
          }
          if (sidebarHidden && autoHideSidebar) {
            setMembersOpen(false);
            if (!showRooms && selected.kind === "room") {
              navigation.push(roomPath(selected.id));
            }
            setSidebarCollapsed(false);
            return;
          }
          setSidebarCollapsed((collapsed) => !collapsed);
        }}
        onHome={() => {
          navigation.push("/");
          setLegalPage(null);
          setShowRooms(true);
          setMobileChat(true);
          setMembersOpen(false);
          setActiveLiveRoom(null);
        }}
        onSettings={() => setSettingsOpen(true)}
      >
        {signedIn && !(liveRoomsView && showRooms && !legalPage) && (
          <NotificationPopover
            buttonRef={notificationButtonRef}
            count={notificationCount}
            hasNotifications={notificationGroups.length > 0}
          >
            {(close) =>
              notificationGroups.map(({ chat, items }) => {
                const expanded = expandedNotifications.includes(chat.id);
                return (
                  <NotificationGroup
                    key={chat.id}
                    id={chat.id}
                    name={
                      chat.kind === "person"
                        ? personLabel(chat.id)
                        : localizedRoomFullName(
                            roomForChat(chat.id),
                            i18n.language,
                          )
                    }
                    dismissName={
                      chat.kind === "room"
                        ? localizedRoomFullName(
                            roomForChat(chat.id),
                            i18n.language,
                          )
                        : chat.name
                    }
                    avatar={<ChatAvatar chat={chat} small />}
                    items={items.map((notification) => {
                      const messageText =
                        notification.kind === "request"
                          ? chat.contact?.message
                          : chat.messages.find(
                              (message) =>
                                message.id === notification.messageId,
                            )?.text;
                      return {
                        ...notification,
                        label: notification.labelKey
                          ? t(notification.labelKey, notification.labelValues)
                          : notification.label,
                        when: localizedFixtureTime(
                          notification.when,
                          i18n.language,
                        ),
                        preview: messageText ? (
                          <MessageText
                            text={messageText}
                            people={mentionIdentities}
                            labelForPerson={(id) =>
                              mentionLabelForPeople(
                                id,
                                chat.kind === "room"
                                  ? (roomMembers[chat.id] ?? roomMembers.lounge)
                                  : undefined,
                              )
                            }
                          />
                        ) : undefined,
                      };
                    })}
                    expanded={expanded}
                    onToggle={() => {
                      setExpandedNotifications((current) =>
                        expanded
                          ? current.filter((id) => id !== chat.id)
                          : [...current, chat.id],
                      );
                    }}
                    onOpen={(notification) => {
                      openNotification(chat, notification);
                      close();
                    }}
                    onDismiss={(id) => dismissNotification(chat.id, id)}
                  />
                );
              })
            }
          </NotificationPopover>
        )}
        <AccountControls
          signedIn={signedIn}
          displayName={guestName ?? accountDisplayName}
          avatarSrc={
            guestName
              ? undefined
              : initialSignedIn === undefined
                ? accountAvatar
                : localAvatar
          }
          isGuest={!!guestName}
          onProfile={
            liveRoomsView && showRooms && !legalPage
              ? undefined
              : () =>
                  guestName
                    ? setSignInOpen("options")
                    : setProfileId("n7q2f6d4")
          }
          onSignOut={signOut}
          onSignIn={() => setSignInOpen("login")}
          onSignUp={() => setSignInOpen("signup")}
          onSettings={() => setSettingsOpen(true)}
        />
      </SiteHeader>
      <div
        role="status"
        className="bg-surface-warning px-4 py-2 text-center text-label text-text-primary"
      >
        {t(
          liveRoomsView && showRooms && !legalPage
            ? activeLiveRoom
              ? "liveChatNotice"
              : "liveRoomsNotice"
            : "previewNotice",
        )}
      </div>
      {!settingsOpen && notificationPreferences.status.endsWith("error") && (
        <div
          role="alert"
          className="flex items-center justify-center gap-3 bg-surface-warning px-4 py-2 text-label text-text-primary"
        >
          {t(`notifications.${notificationPreferences.status}`, {
            ns: "media",
          })}
          <button
            type="button"
            onClick={notificationPreferences.retry}
            className="rounded-option border-0 bg-surface-base px-3 py-1 text-text-primary hover:bg-surface-hover"
          >
            {t("notifications.retry", { ns: "media" })}
          </button>
        </div>
      )}
      <AppLayout>
        <main
          className={`app ${!signedIn ? "logged-out show-chat" : mobileChat ? "show-chat" : ""} ${sidebarHidden ? "sidebar-collapsed" : ""} ${membersOpen && ((!showRooms && selected.kind === "room") || (showRooms && liveRoomsView && activeLiveRoom && !legalPage)) ? "show-room-members" : ""}`}
        >
          {signedIn && liveRoomsView && showRooms && !legalPage && (
            <LiveRoomSidebar
              hidden={sidebarHidden}
              active={activeLiveRoom}
              rooms={liveChat.state?.rooms ?? {}}
              names={liveRoomNames}
              onBrowse={openRooms}
              onOpen={(slug) => {
                const room = liveRoomNames[slug];
                if (room) void openLiveRoom(room);
              }}
            />
          )}
          {signedIn && (!liveRoomsView || !showRooms || !!legalPage) && (
            <ChatSidebar
              ref={chatSidebarRef}
              hidden={sidebarHidden}
              roomsSelected={showRooms && !legalPage}
              onBrowseRooms={openRooms}
              query={query}
              onQueryChange={setQuery}
              filter={filter}
              onFilterChange={setFilter}
            >
              <SidebarList
                ref={chatListRef}
                kind="chat"
                label={t("chatList")}
                onFocusedChange={setFocusedChatId}
              >
                {visibleChats.map((chat, index) => (
                  <Fragment key={chat.id}>
                    {filter === "All" &&
                      (index === 0 ||
                        chatSection(visibleChats[index - 1]) !==
                          chatSection(chat)) && (
                        <h2 className="px-2.5 pt-3.5 pb-1.5 text-label font-bold text-text-muted">
                          {t(
                            (
                              {
                                Favorites: "favorites",
                                Messages: "messages",
                                Rooms: "rooms",
                              } as const
                            )[chatSection(chat)],
                          )}
                        </h2>
                      )}
                    <SidebarListItem
                      id={chat.id}
                      name={
                        chat.kind === "person"
                          ? personLabelAmong(chat, visibleChatPeople)
                          : localizedRoomFullName(
                              roomForChat(chat.id),
                              i18n.language,
                            )
                      }
                      avatar={<ChatAvatar chat={chat} />}
                      status={
                        chat.kind === "person"
                          ? localizedStatus(chat.status, i18n.language)
                          : undefined
                      }
                      time={
                        chat.kind === "person" && chat.activityAt !== undefined
                          ? relativeTime(chat.activityAt, now, i18n.language)
                          : undefined
                      }
                      summary={
                        chat.kind === "room" ? (
                          <>
                            {t("here", {
                              count: roomForChat(chat.id).people,
                            })}{" "}
                            ·{" "}
                            {chat.activityAt !== undefined
                              ? t("youWrote", {
                                  time: relativeTime(
                                    chat.activityAt,
                                    now,
                                    i18n.language,
                                  ),
                                })
                              : favoriteUnjoinedRooms.some(
                                    (room) => room.id === chat.id,
                                  )
                                ? t("notVisited")
                                : t("visited")}
                          </>
                        ) : (
                          localizedPreview(chat, i18n.language)
                        )
                      }
                      selected={!showRooms && selectedId === chat.id}
                      highlighted={
                        (chat.kind === "person" &&
                          (chat.unreadCount ?? 0) > 0 &&
                          !notificationsOff(chat.id)) ||
                        hasUnreadRoomNotification(chat)
                      }
                      unreadLabel={
                        chat.kind === "person" && (chat.unreadCount ?? 0) > 0
                          ? "Unread"
                          : hasUnreadRoomNotification(chat)
                            ? "Unread notification"
                            : undefined
                      }
                      tabIndex={chat.id === chatStopId ? 0 : -1}
                      leadingBadges={
                        <>
                          {(chat.kind === "person"
                            ? favorites.includes(chat.id)
                            : favoriteRooms.includes(chat.id)) && (
                            <FavoriteTag />
                          )}
                          {notificationsOff(chat.id) && <MutedTag />}
                        </>
                      }
                      badges={
                        chat.kind === "person" ? (
                          <SafetyTags
                            blocked={
                              blockedPeople.includes(chat.id) ||
                              reportedPeople.includes(chat.id)
                            }
                            reported={reportedPeople.includes(chat.id)}
                          />
                        ) : undefined
                      }
                      onOpen={() => {
                        const room = favoriteUnjoinedRooms.some(
                          (item) => item.id === chat.id,
                        )
                          ? discoverRooms.find((item) => item.id === chat.id)
                          : undefined;
                        if (room) openRoom(room);
                        else openChat(chat.id);
                      }}
                      actions={
                        chat.kind === "person" ? (
                          personActions(
                            chat.id,
                            <MoreHorizontal size={20} aria-hidden="true" />,
                            {
                              listButton: true,
                              chatId: chat.id,
                              tabIndex: -1,
                              name: personLabelAmong(chat, visibleChatPeople),
                            },
                          )
                        ) : (
                          <RoomActionMenu
                            name={localizedRoomFullName(
                              roomForChat(chat.id),
                              i18n.language,
                            )}
                            content={
                              <MoreHorizontal size={20} aria-hidden="true" />
                            }
                            listButton
                            tabIndex={-1}
                            favorite={favoriteRooms.includes(chat.id)}
                            notificationsOff={notificationsOff(chat.id)}
                            onFavorite={(event) => {
                              if (
                                event.detail === 0 &&
                                (filter === "Favorites" || filter === "All") &&
                                favoriteRooms.includes(chat.id)
                              ) {
                                restoreChatFocusAfterRemoval(chat.id);
                              }
                              toggleFavoriteRoom(chat.id);
                            }}
                            onToggleNotifications={
                              favoriteUnjoinedRooms.some(
                                (room) => room.id === chat.id,
                              ) ||
                              blockedPeople.includes(chat.id) ||
                              reportedPeople.includes(chat.id)
                                ? undefined
                                : () => toggleNotifications(chat.id)
                            }
                            onRemove={
                              favoriteUnjoinedRooms.some(
                                (room) => room.id === chat.id,
                              )
                                ? undefined
                                : removeChatHandler(chat.id)
                            }
                          />
                        )
                      }
                    />
                  </Fragment>
                ))}
                {visibleChats.length === 0 && (
                  <SidebarListEmpty>
                    {query.trim()
                      ? t("noChats")
                      : filter === "Favorites"
                        ? t("noFavorites")
                        : filter === "Blocked & reported"
                          ? t("noBlockedPeople")
                          : t("noChats")}
                  </SidebarListEmpty>
                )}
              </SidebarList>
            </ChatSidebar>
          )}

          <div className="center-column flex min-h-0 min-w-0 flex-1 flex-col chat-mobile:contents">
            <ConversationLayout>
              <div>
                {legalPage === "about" ? (
                  <Conversation flat>
                    <section
                      className="border-0"
                      aria-label={t("media:about.title")}
                    >
                      <ScrollArea className="min-h-0 flex-1 overflow-y-auto [&_.scroll-content]:flex [&_.scroll-content]:min-h-full [&_.scroll-content]:flex-col">
                        <div className="prototype-about mx-auto w-site-content-width p-8 leading-normal chat-mobile:px-4">
                          <AboutPage embedded />
                        </div>
                        <SiteFooter onNavigate={openLegalPage} />
                      </ScrollArea>
                    </section>
                  </Conversation>
                ) : legalPage ? (
                  <LegalPage
                    key={legalPage}
                    document={legalText[legalPage]}
                    updated={legalText.updated}
                    contactEmail={CONTACT_EMAIL}
                    onNavigate={openLegalPage}
                  />
                ) : showRooms &&
                  liveRoomsView &&
                  activeLiveRoom &&
                  liveChat.state?.rooms[activeLiveRoom] ? (
                  <LiveRoomChat
                    room={liveChat.state.rooms[activeLiveRoom]}
                    name={liveRoomNames[activeLiveRoom]?.name ?? activeLiveRoom}
                    theme={liveRoomNames[activeLiveRoom]?.category ?? "casual"}
                    session={liveChat.state.session}
                    accountToken={accountToken}
                    showMovements={showMovements}
                    onBlockedIdsChange={updateLiveBlockedIds}
                    ownGuestIds={loadSession()?.guestIds ?? []}
                    status={liveChat.state.status}
                    connectionError={liveChat.state.error}
                    draft={liveDrafts[activeLiveRoom] ?? ""}
                    onDraftChange={(value) =>
                      setLiveDrafts((current) => ({
                        ...current,
                        [activeLiveRoom]: value,
                      }))
                    }
                    membersOpen={membersOpen}
                    onMembersOpen={setMembersOpen}
                    onBrowse={openRooms}
                    onLeave={async () => {
                      const result = liveChat.client
                        ? await liveChat.client.leave(activeLiveRoom)
                        : { ok: false as const, error: "connection_lost" };
                      if (result.ok) {
                        setActiveLiveRoom(null);
                        setMembersOpen(false);
                      }
                      return result;
                    }}
                    onSend={(text) =>
                      liveChat.client
                        ? liveChat.client.send(activeLiveRoom, text)
                        : Promise.resolve({
                            ok: false as const,
                            error: "connection_lost",
                          })
                    }
                    onReact={(messageId, emoji) =>
                      liveChat.client
                        ? liveChat.client.react(
                            activeLiveRoom,
                            messageId,
                            emoji,
                          )
                        : Promise.resolve({
                            ok: false as const,
                            error: "connection_lost",
                          })
                    }
                    onReportMessages={(slug, ids, reason, note, key) =>
                      liveChat.client
                        ? liveChat.client.reportMessages(
                            slug,
                            ids,
                            reason,
                            note,
                            key,
                          )
                        : Promise.resolve({
                            ok: false as const,
                            error: "connection_lost",
                          })
                    }
                  />
                ) : showRooms ? (
                  <RoomsOverview
                    onNavigate={openLegalPage}
                    notice={
                      <>
                        <div
                          role="group"
                          aria-label={t("roomsView")}
                          className="mb-4 flex flex-wrap gap-2"
                        >
                          {[true, false].map((live) => (
                            <button
                              key={String(live)}
                              type="button"
                              aria-pressed={liveRoomsView === live}
                              onClick={() => setLiveRoomsView(live)}
                              className={`rounded-option border-0 px-3 py-2 text-label font-semibold ${liveRoomsView === live ? "bg-surface-tab-selected text-text-tab-selected" : "bg-surface-tab text-text-tab hover:bg-surface-hover"}`}
                            >
                              {t(live ? "liveRooms" : "previewRooms")}
                            </button>
                          ))}
                        </div>
                        {liveRoomsView && liveConnecting && (
                          <p
                            role="status"
                            className="mb-4 text-label text-text-muted"
                          >
                            {t("liveRoomConnecting")}
                          </p>
                        )}
                        {liveRoomsView &&
                          (liveError ?? liveChat.state?.error) && (
                            <p
                              role="alert"
                              className="mb-4 text-label text-dialog-error"
                            >
                              {(liveError ?? liveChat.state?.error) ===
                              "room_limit"
                                ? t("liveRoomLimit")
                                : t(
                                    `errors.${liveError ?? liveChat.state?.error}`,
                                    {
                                      ns: "media",
                                      defaultValue: t("errors.connection", {
                                        ns: "media",
                                      }),
                                    },
                                  )}
                            </p>
                          )}
                      </>
                    }
                    hero={
                      <RoomsHero
                        description={
                          liveRoomsView
                            ? t("liveRoomsHeroDescription")
                            : undefined
                        }
                        icons={roomSections.map(({ category, icon }) => ({
                          id: category,
                          theme: roomThemes[category],
                          icon,
                        }))}
                      />
                    }
                  >
                    {liveRoomsView ? (
                      <LiveRoomList
                        onOpen={(room) => void openLiveRoom(room)}
                        busy={liveConnecting}
                        joinedRooms={Object.values(liveChat.state?.rooms ?? {})
                          .filter((room) => room.joined)
                          .map((room) => room.slug)}
                        sections={roomSections.map(({ category, icon }) => ({
                          category: liveRoomCategories[category],
                          title: t(`roomSections.${category}.title`),
                          description: t(
                            `roomSections.${category}.description`,
                          ),
                          theme: roomThemes[category],
                          icon,
                        }))}
                      />
                    ) : (
                      roomSections.map(({ category, icon: Icon }) => {
                        const rooms = discoverRooms.filter(
                          (room) => room.category === category,
                        );
                        const roomGroups = [
                          rooms.filter((room) => !room.isRegion),
                          rooms.filter((room) => room.isRegion),
                        ];
                        return (
                          <RoomSection
                            key={category}
                            title={t(`roomSections.${category}.title`)}
                            description={t(
                              `roomSections.${category}.description`,
                            )}
                            theme={roomThemes[category]}
                            icon={<Icon size={20} aria-hidden="true" />}
                          >
                            {roomGroups.map(
                              (group, index) =>
                                group.length > 0 && (
                                  <Fragment key={index}>
                                    {index === 1 && (
                                      <hr className="mx-section-inset my-0 border-0 border-t border-solid border-border-list-divider" />
                                    )}
                                    <div className="p-1.5">
                                      {group.map((room) => {
                                        const joined = chats.some(
                                          (chat) => chat.id === room.id,
                                        );
                                        return (
                                          <RoomListItem
                                            key={room.id}
                                            name={localizedRoomListName(
                                              room,
                                              i18n.language,
                                            )}
                                            fullName={localizedRoomFullName(
                                              room,
                                              i18n.language,
                                            )}
                                            description={localizedRoomDescription(
                                              room,
                                              i18n.language,
                                            )}
                                            people={room.people}
                                            joined={joined}
                                            favorite={favoriteRooms.includes(
                                              room.id,
                                            )}
                                            onOpen={() => openRoom(room)}
                                          />
                                        );
                                      })}
                                    </div>
                                  </Fragment>
                                ),
                            )}
                          </RoomSection>
                        );
                      })
                    )}
                  </RoomsOverview>
                ) : (
                  <Conversation>
                    <section
                      ref={conversationRef}
                      aria-label={t("conversationWith", {
                        name: selectedLabel,
                      })}
                    >
                      <ConversationHeader
                        title={
                          selected.kind === "room"
                            ? selectedRoomCategory === "Men seeking men"
                              ? t("menSeekingMen")
                              : selectedRoomCategory === "Women seeking women"
                                ? t("womenSeekingWomen")
                                : t(
                                    `roomSections.${roomForChat(selected.id).category}.title`,
                                  )
                            : selectedLabel
                        }
                        roomTitle={
                          selected.kind === "room"
                            ? localizedRoomListName(
                                roomForChat(selected.id),
                                i18n.language,
                              )
                            : undefined
                        }
                        roomTheme={chatRoomTheme(selected)}
                        personStatus={
                          selected.kind === "person"
                            ? localizedStatus(selected.status, i18n.language)
                            : undefined
                        }
                        favorite={
                          selected.kind === "person"
                            ? favorites.includes(selected.id)
                            : favoriteRooms.includes(selected.id)
                        }
                        muted={notificationsOff(selected.id)}
                        blocked={chatBlocked || chatReported}
                        reported={chatReported}
                        searching={showMessageSearch}
                        backToRoom={
                          selected.kind === "person" &&
                          returnToRoom?.personId === selected.id
                        }
                        onBack={() => {
                          if (
                            selected.kind === "person" &&
                            returnToRoom?.personId === selected.id
                          ) {
                            openChat(
                              returnToRoom.roomId,
                              undefined,
                              returnToRoom.people,
                            );
                            return;
                          }
                          if (!signedIn) {
                            openRooms();
                            return;
                          }
                          navigation.push("/chats");
                          setMobileChat(false);
                          setSidebarCollapsed(false);
                          setShowMessageSearch(false);
                          setMessageQuery("");
                          setMembersOpen(false);
                        }}
                        avatar={
                          selected.kind === "person" ? (
                            personActions(
                              selected.id,
                              <ChatAvatar chat={selected} small />,
                            )
                          ) : (
                            <ChatAvatar chat={selected} small />
                          )
                        }
                        search={
                          <MessageSearch
                            open={showMessageSearch}
                            name={selectedLabel}
                            value={messageQuery}
                            onChange={setMessageQuery}
                            onOpen={() => setShowMessageSearch(true)}
                            onClose={closeMessageSearch}
                            onDismissEmpty={() => {
                              setShowMessageSearch(false);
                              setMessageQuery("");
                            }}
                            inputRef={messageSearchRef}
                            buttonRef={messageSearchButtonRef}
                          />
                        }
                        actions={
                          selected.kind === "person" ? (
                            personActions(
                              selected.id,
                              <MoreHorizontal size={21} aria-hidden="true" />,
                              {
                                chatId: selected.id,
                                iconButton: true,
                                alignEnd: true,
                              },
                            )
                          ) : (
                            <RoomActionMenu
                              name={selectedLabel}
                              content={
                                <MoreHorizontal size={21} aria-hidden="true" />
                              }
                              iconButton
                              alignEnd
                              favorite={favoriteRooms.includes(selected.id)}
                              notificationsOff={notificationsOff(selected.id)}
                              onFavorite={() => toggleFavoriteRoom(selected.id)}
                              onToggleNotifications={
                                blockedPeople.includes(selected.id) ||
                                reportedPeople.includes(selected.id)
                                  ? undefined
                                  : () => toggleNotifications(selected.id)
                              }
                            />
                          )
                        }
                        membersToggle={
                          selected.kind === "room" ? (
                            <IconButton>
                              <button
                                type="button"
                                ref={membersToggleRef}
                                className="members-toggle shrink-0"
                                onPointerDown={(event) => {
                                  if (
                                    showMessageSearch &&
                                    !messageQuery.trim()
                                  ) {
                                    event.preventDefault();
                                  }
                                }}
                                onClick={(event) => {
                                  if (
                                    showMessageSearch &&
                                    !messageQuery.trim()
                                  ) {
                                    setShowMessageSearch(false);
                                  }
                                  focusMembersAfterOpen.current = !membersOpen;
                                  navigation.push(
                                    roomPath(selected.id, !membersOpen),
                                  );
                                  setMembersOpen((open) => !open);
                                  event.currentTarget.focus();
                                }}
                                aria-label={
                                  membersOpen
                                    ? t("collapseMembers")
                                    : t("expandMembers")
                                }
                                aria-controls="room-members-sidebar"
                                aria-expanded={membersOpen}
                              >
                                {membersOpen ? (
                                  <PanelRightClose
                                    size={21}
                                    aria-hidden="true"
                                  />
                                ) : (
                                  <UsersRound size={21} aria-hidden="true" />
                                )}
                              </button>
                            </IconButton>
                          ) : undefined
                        }
                      />
                      <MessageList
                        name={selectedLabel}
                        viewportRef={messagesRef}
                        onFocus={messageNavigation.onFocus}
                        onKeyDownCapture={(event) => {
                          if (
                            event.altKey ||
                            event.ctrlKey ||
                            event.metaKey ||
                            !(event.target instanceof HTMLElement) ||
                            !event.currentTarget.contains(event.target)
                          )
                            return;
                          if (event.key === "Tab") {
                            const message =
                              event.target.closest<HTMLElement>(
                                "[data-message]",
                              );
                            const stop =
                              message?.querySelector<HTMLElement>(
                                "[data-nav-id]",
                              );
                            if (stop && event.target !== stop) stop.focus();
                            return;
                          }
                          if (!event.shiftKey)
                            messageNavigation.onKeyDownCapture(event);
                        }}
                      >
                        {normalizedMessageQuery ? (
                          <MessageSearchResults
                            count={visibleMessages.length}
                          />
                        ) : (
                          <ConversationIntro
                            avatar={
                              selected.kind === "person" ? (
                                personActions(
                                  selected.id,
                                  <ChatAvatar chat={selected} />,
                                  { tabIndex: -1 },
                                )
                              ) : (
                                <ChatAvatar chat={selected} />
                              )
                            }
                            name={selectedLabel}
                            description={
                              selected.kind === "room"
                                ? t("roomIntro")
                                : selected.contact
                                  ? t(
                                      selected.contact.initiator === "you"
                                        ? "youRequestedContact"
                                        : "personRequestedContact",
                                      {
                                        name: selectedLabel,
                                        time: localizedFixtureTime(
                                          selected.contact.when,
                                          i18n.language,
                                        ),
                                      },
                                    )
                                  : chatReadOnly || declinedRequest
                                    ? t("noMessagesExchanged")
                                    : needsIntroduction
                                      ? t("requestIntroduction")
                                      : t("sayHello", {
                                          name: selected.name.split(" ")[0],
                                        })
                            }
                            detail={selected.kind === "person"}
                            requestMessage={
                              selected.kind === "person"
                                ? selected.contact?.message
                                : undefined
                            }
                          />
                        )}
                        {!normalizedMessageQuery &&
                          selected.kind === "room" &&
                          (historyStart > 0 ? (
                            <HistoryControls
                              direction="older"
                              remaining={historyStart}
                              onLoad={() => loadHistory("older")}
                            />
                          ) : (
                            <HistoryControls direction="beginning" />
                          ))}
                        {!normalizedMessageQuery &&
                          events.map((event, index) =>
                            event.afterMessage === 0 ? (
                              <ConversationEvent
                                key={index}
                                event={localizedEvent(event, i18n.language)}
                                name={selectedLabel}
                              />
                            ) : null,
                          )}
                        {visibleMessages.map((message, index) => {
                          const previous = visibleMessages[index - 1];
                          const next = visibleMessages[index + 1];
                          const originalIndex =
                            selected.messages.indexOf(message);
                          const messageId = message.id;
                          const messageKey = messageKeys[index];
                          const messageReactions = reactions[messageKey] ?? [];
                          const personId =
                            selected.kind === "person"
                              ? selected.id
                              : (message.authorId ?? "");
                          const personName = personId
                            ? roomPeople
                              ? personLabelAmong(
                                  personById(personId),
                                  roomPeople,
                                )
                              : personLabel(personId)
                            : message.author;
                          const reported = reportedPeople.includes(personId);
                          const senderBlocked =
                            blockedPeople.includes(personId) || reported;
                          const continues =
                            previous?.author === message.author &&
                            previous.authorId === message.authorId &&
                            previous.own === message.own &&
                            !message.time &&
                            (normalizedMessageQuery ||
                              !events.some(
                                (event) => event.afterMessage === originalIndex,
                              ));
                          const followedBySame =
                            next?.author === message.author &&
                            next.authorId === message.authorId &&
                            next.own === message.own &&
                            !next.time &&
                            (normalizedMessageQuery ||
                              !events.some(
                                (event) =>
                                  event.afterMessage === originalIndex + 1,
                              ));
                          return (
                            <Fragment key={messageKey}>
                              <MessageRow
                                messageId={message.id}
                                timestamp={
                                  message.time
                                    ? localizedFixtureTime(
                                        message.time,
                                        i18n.language,
                                      )
                                    : undefined
                                }
                                own={message.own}
                                continuation={!!continues}
                                hasNext={!!followedBySame}
                                notificationTarget={
                                  chatWindow?.targetId === message.id &&
                                  message.id !== undefined
                                }
                                onKeyDown={onPrototypeMessageKey}
                                onInteraction={fitMessageActions}
                                avatar={
                                  !message.own && !followedBySame
                                    ? personActions(
                                        personId,
                                        <MessageAvatar>
                                          <img
                                            src={personAvatar(
                                              message.author,
                                              personId,
                                            )}
                                            alt=""
                                          />
                                        </MessageAvatar>,
                                        {
                                          sourceRoom:
                                            selected.kind === "room"
                                              ? selected.name
                                              : undefined,
                                          tabIndex: -1,
                                          name: personName,
                                        },
                                      )
                                    : undefined
                                }
                                sender={
                                  !message.own &&
                                  selected.kind === "room" &&
                                  !continues ? (
                                    <>
                                      {personId
                                        ? personLabelAmong(
                                            personById(personId),
                                            roomPeople ?? [],
                                            message.author,
                                          )
                                        : message.author}
                                      {favorites.includes(personId) && (
                                        <FavoriteTag />
                                      )}
                                      {notificationsOff(personId) && (
                                        <MutedTag />
                                      )}
                                      <SafetyTags
                                        blocked={senderBlocked}
                                        reported={reported}
                                      />
                                    </>
                                  ) : undefined
                                }
                                reactions={
                                  <MessageReactions
                                    received={message.receivedReactions}
                                    own={message.own ? [] : messageReactions}
                                    readOnly={chatReadOnly || senderBlocked}
                                    onRemove={(emoji) =>
                                      toggleReaction(messageKey, emoji)
                                    }
                                  />
                                }
                              >
                                <MessageBubble
                                  own={message.own}
                                  navigationId={messageKey}
                                  tabIndex={
                                    messageNavigation.stopId === messageKey
                                      ? 0
                                      : -1
                                  }
                                  describedBy={`sent-at-${messageKey}`}
                                  label={t("openPrivateChat", {
                                    name: personName,
                                    message: `${message.replyTo ? t("replyContext", { author: replyAuthorLabel(message.replyTo, roomPeople), message: message.replyTo.text }) : ""}${message.text}`,
                                  })}
                                  onOpen={
                                    selected.kind === "room" &&
                                    !message.own &&
                                    !messageParts(message.text).some(
                                      (part) => part.gif || part.youtube,
                                    )
                                      ? () => openPersonChat(personId)
                                      : undefined
                                  }
                                >
                                  {message.replyTo && (
                                    <ReplyQuote
                                      reply={message.replyTo}
                                      people={roomPeople}
                                    />
                                  )}
                                  <MessageContent
                                    text={message.text}
                                    people={mentionIdentities}
                                    labelForPerson={(id) =>
                                      mentionLabelForPeople(id, roomPeople)
                                    }
                                  />
                                </MessageBubble>
                                <MessageActions
                                  time={localizedFixtureTime(
                                    message.sentAt,
                                    i18n.language,
                                  )}
                                  timeId={`sent-at-${messageKey}`}
                                  own={message.own ?? false}
                                  readOnly={chatReadOnly || senderBlocked}
                                  reactions={messageReactions}
                                  onToggleReaction={(emoji) =>
                                    toggleReaction(messageKey, emoji)
                                  }
                                  onReply={
                                    !pendingRequest &&
                                    !declinedRequest &&
                                    messageId
                                      ? () => {
                                          setReplyDrafts((current) => ({
                                            ...current,
                                            [selectedId]: {
                                              messageId,
                                              author: personName,
                                              avatarName: message.author,
                                              authorId: personId || undefined,
                                              text: message.text,
                                            },
                                          }));
                                          composerRef.current?.focus();
                                        }
                                      : undefined
                                  }
                                  onReport={() =>
                                    setReportDraft({
                                      personId,
                                      scope: "message",
                                      messageText: message.text,
                                      sourceRoom:
                                        selected.kind === "room"
                                          ? selected.name
                                          : undefined,
                                    })
                                  }
                                />
                              </MessageRow>
                              {!normalizedMessageQuery &&
                                events.map((event, eventIndex) =>
                                  event.afterMessage === originalIndex + 1 ? (
                                    <ConversationEvent
                                      key={eventIndex}
                                      event={localizedEvent(
                                        event,
                                        i18n.language,
                                      )}
                                      name={selectedLabel}
                                    />
                                  ) : null,
                                )}
                            </Fragment>
                          );
                        })}
                        {!normalizedMessageQuery &&
                          selected.kind === "room" &&
                          historyEnd < selected.messages.length && (
                            <HistoryControls
                              direction="newer"
                              remaining={selected.messages.length - historyEnd}
                              onLoad={() => loadHistory("newer")}
                            />
                          )}
                      </MessageList>
                      {!normalizedMessageQuery &&
                        selected.kind === "room" &&
                        historyEnd < selected.messages.length && (
                          <HistoryControls
                            direction="latest"
                            onLoad={() => setMessageWindow(null)}
                          />
                        )}
                      {chatReadOnly ? (
                        <ConversationNotice
                          kind="read-only"
                          name={selectedLabel}
                          blocked={chatBlocked}
                          reported={chatReported}
                          blockedByPerson={blockedByPerson}
                          onAction={() =>
                            chatReported
                              ? setReportId(selected.id)
                              : changeBlocked(selected.id, false)
                          }
                        />
                      ) : pendingRequest ? (
                        <ConversationNotice
                          kind={
                            selected.contact?.initiator === "them"
                              ? "incoming"
                              : "outgoing"
                          }
                          name={selectedLabel}
                          onRespond={respondToRequest}
                        />
                      ) : declinedRequest ? (
                        <ConversationNotice
                          kind="declined"
                          name={selectedLabel}
                          onRespond={respondToRequest}
                        />
                      ) : (
                        <MessageComposer
                          conversationKey={selectedId}
                          name={selectedLabel}
                          value={drafts[selectedId] ?? ""}
                          onChange={(value) =>
                            setDrafts((current) => ({
                              ...current,
                              [selectedId]: value,
                            }))
                          }
                          onSubmit={sendMessage}
                          onEmoji={insertEmoji}
                          onGif={(url) => insertAttachment("gif", url)}
                          onYouTube={(url) => insertAttachment("youtube", url)}
                          needsIntroduction={needsIntroduction}
                          labelForPerson={
                            roomPeople
                              ? (id) =>
                                  personLabelAmong(personById(id), roomPeople)
                              : undefined
                          }
                          people={
                            selected.kind === "room"
                              ? members
                                  .filter((person) => !person.own)
                                  .map((person): Partner => ({
                                    guestId: person.id,
                                    nickname: person.name,
                                    role: person.moderator
                                      ? "moderator"
                                      : "guest",
                                    avatar: "other",
                                  }))
                              : []
                          }
                          inputRef={composerRef}
                          reply={
                            replyDrafts[selectedId] && (
                              <ReplyQuote
                                reply={replyDrafts[selectedId]}
                                people={roomPeople}
                              />
                            )
                          }
                          onCancelReply={() => {
                            setReplyDrafts((current) => ({
                              ...current,
                              [selectedId]: undefined,
                            }));
                            composerRef.current?.focus();
                          }}
                        />
                      )}
                    </section>
                  </Conversation>
                )}
                {!showRooms && selected.kind === "room" && (
                  <RoomMembersSidebar
                    ref={membersSidebarRef}
                    open={membersOpen}
                    theme={chatRoomTheme(selected)}
                    onClose={() => {
                      focusMembersAfterClose.current = true;
                      navigation.push(roomPath(selected.id, false));
                      setMembersOpen(false);
                    }}
                    filters={
                      <MemberFilters
                        selectedCategories={selectedMemberCategories}
                        onCategoriesChange={setSelectedMemberCategories}
                        ageRange={ageRange}
                        onAgeRangeChange={setAgeRange}
                      />
                    }
                  >
                    <SidebarList
                      ref={memberListRef}
                      kind="member"
                      label={t("roomMemberList")}
                      onFocusedChange={setFocusedMemberId}
                    >
                      {visibleMembers.map((member) => {
                        const Icon =
                          memberCategoryIcons[
                            member.moderator ? "Moderators" : member.gender
                          ];
                        const status =
                          chats.find(
                            (chat) =>
                              chat.kind === "person" && chat.id === member.id,
                          )?.status ?? "Active now";
                        return (
                          <SidebarListItem
                            key={member.id}
                            id={member.id}
                            kind="member"
                            moderator={member.moderator}
                            name={personLabelAmong(member, visibleMembers)}
                            status={localizedStatus(status, i18n.language)}
                            tabIndex={member.id === memberStopId ? 0 : -1}
                            avatar={
                              <Avatar
                                kind="person"
                                color={
                                  member.moderator
                                    ? "moderator-avatar"
                                    : member.color
                                }
                                src={personAvatar(member.name, member.id)}
                                presence={statusColor(status)}
                              />
                            }
                            nameBadges={
                              <>
                                {favorites.includes(member.id) && (
                                  <FavoriteTag />
                                )}
                                {notificationsOff(member.id) && <MutedTag />}
                              </>
                            }
                            summary={
                              <MemberCategoryLabel>
                                <Icon size={15} aria-hidden="true" />
                                {member.moderator
                                  ? t("moderator")
                                  : t(
                                      (
                                        {
                                          Woman: "woman",
                                          Man: "man",
                                          "Non-binary": "nonBinary",
                                          Other: "other",
                                        } as const
                                      )[member.gender],
                                    )}{" "}
                                · {member.age}
                              </MemberCategoryLabel>
                            }
                            onOpen={(event) => {
                              focusChatAfterMemberOpen.current =
                                event.detail === 0;
                              openPersonChat(member.id);
                            }}
                            actions={personActions(
                              member.id,
                              <MoreHorizontal size={20} aria-hidden="true" />,
                              {
                                listButton: true,
                                sourceRoom: selected.name,
                                tabIndex: -1,
                                sourceMember: true,
                                name: personLabelAmong(member, visibleMembers),
                              },
                            )}
                          />
                        );
                      })}
                      {visibleMembers.length === 0 && (
                        <SidebarListEmpty>
                          {t("noMatchingPeople")}
                        </SidebarListEmpty>
                      )}
                    </SidebarList>
                  </RoomMembersSidebar>
                )}
              </div>
            </ConversationLayout>
          </div>
        </main>
      </AppLayout>
      {signInOpen && (
        <SignInDialog
          initialView={signInOpen}
          claimName={pendingLiveRoom ? null : guestName}
          returnPath={
            pendingLiveRoom
              ? "/"
              : pendingRoom
                ? `/rooms/${encodeURIComponent(pendingRoom.id)}`
                : undefined
          }
          onClaim={(input, nickname, humanToken) =>
            claimAccount(nickname, humanToken, input)
          }
          room={
            pendingLiveRoom
              ? { name: pendingLiveRoom.name }
              : pendingRoom
                ? { name: localizedRoomFullName(pendingRoom, i18n.language) }
                : null
          }
          onClose={() => {
            if (liveConnecting) return;
            setSignInOpen(false);
            setPendingRoom(null);
            setPendingLiveRoom(null);
          }}
          onSignIn={async (name, humanToken) => {
            if (pendingLiveRoom) {
              const attempt = ++liveAttemptRef.current;
              const identity = name
                ? { nickname: name, token: undefined }
                : liveAccountRef.current;
              if (!identity) throw new SignInError("connection");
              setLiveConnecting(true);
              const result = await liveChat.connect(identity.nickname, {
                token: identity.token,
                humanToken,
              });
              if (attempt !== liveAttemptRef.current)
                throw new SignInError("connection_lost");
              if (!result.ok) {
                setLiveConnecting(false);
                throw new SignInError(result.error);
              }
              if (persistSession) {
                saveSession({
                  nickname: identity.nickname,
                  ...(identity.token ? { token: identity.token } : {}),
                  guestIds: [result.session.guestId],
                  ...(result.session.resumeSecret
                    ? {
                        resume: {
                          guestId: result.session.guestId,
                          secret: result.session.resumeSecret,
                        },
                      }
                    : {}),
                });
              }
              const joined = await result.client.join(pendingLiveRoom.slug);
              if (attempt !== liveAttemptRef.current)
                throw new SignInError("connection_lost");
              setLiveConnecting(false);
              if (joined.ok) {
                setActiveLiveRoom(pendingLiveRoom.slug);
                setMobileChat(true);
                setMembersOpen(!mobileViewport);
              } else {
                setLiveError(joined.error);
              }
              setPendingLiveRoom(null);
            }
            setSignedIn(true);
            setGuestName(name ?? null);
            setSidebarCollapsed(false);
            setSignInOpen(false);
            if (pendingRoom) enterRoom(pendingRoom);
            setPendingRoom(null);
          }}
          onAccount={(session) => {
            if ("profile" in session) {
              liveAccountRef.current = {
                nickname: session.profile.nickname,
                token: session.token,
              };
              if (persistSession) {
                clearSession();
                saveAccount(accountOf(session));
              }
              setAccountDisplayName(session.profile.nickname);
              setAccountPicture(session.profile.picture);
              setAccountToken(persistSession ? session.token : undefined);
            } else {
              liveAccountRef.current = {
                nickname: session.name,
                token: session.token,
              };
              if (persistSession) {
                clearAccount();
                clearSession();
                saveModerator({ nickname: session.name, token: session.token });
                saveSession({ nickname: session.name, token: session.token });
              }
              setAccountDisplayName(session.name);
              setAccountPicture(undefined);
              setAccountToken(persistSession ? session.token : undefined);
            }
            setGuestName(null);
          }}
          onLegal={(page) => {
            setSignInOpen(false);
            setPendingRoom(null);
            openLegalPage(page);
          }}
        />
      )}
      <ProfileDialog
        open={profileId !== null}
        onClose={() => {
          if (savingProfile) return;
          if (editingProfile) setEditingProfile(false);
          else setProfileId(null);
        }}
        displayName={
          profileId
            ? personLabel(profileId, profileName ?? undefined)
            : undefined
        }
        avatarSrc={profileAvatar}
        status={profileStatusLabel}
        presence={profilePresence}
        profile={profile}
        age={profileAge}
        gender={profileGender}
        genderIcon={GenderIcon && <GenderIcon size={16} aria-hidden="true" />}
        countryFlag={CountryFlag && <CountryFlag aria-hidden="true" />}
        onEdit={
          profileId === "n7q2f6d4" ? () => setEditingProfile(true) : undefined
        }
        saving={savingProfile}
        gallery={
          profileId === "n7q2f6d4"
            ? localImages
                .filter((image) => /^[1-5]\.webp$/.test(image))
                .map(
                  (image) => `/__prototype-images/${image}?v=${imageVersion}`,
                )
            : undefined
        }
        editor={
          editingProfile ? (
            <OwnProfileEditor
              name={accountDisplayName}
              profile={ownProfile}
              avatarSrc={profileAvatar}
              status={profileStatusLabel}
              presence={profilePresence}
              images={localImages}
              imageVersion={imageVersion}
              imageError={
                imageStatus === "ready"
                  ? ""
                  : t(
                      imageStatus === "loading"
                        ? "imagesLoading"
                        : "imageLoadError",
                    )
              }
              onImagesChanged={refreshLocalImages}
              onSavingChange={setSavingProfile}
              onSave={(name, next) => {
                setAccountDisplayName(name);
                setOwnProfile(next);
              }}
              onClose={() => setEditingProfile(false)}
            />
          ) : undefined
        }
      />
      {settingsOpen && (
        <SettingsDialog
          movements={{
            checked: showMovements,
            onChange: (checked) => {
              setShowMovements(checked);
              saveShowMovements(checked);
            },
          }}
          notifications={notificationPreferences}
          onClose={() => {
            notificationPreferences.flush();
            setSettingsOpen(false);
          }}
        />
      )}
      <ReportDetailsDialog
        open={reportId !== null}
        onClose={() => setReportId(null)}
        personName={reportId ? personLabel(reportId) : undefined}
        reports={
          reportId
            ? reports[reportId]?.map((report) => ({
                ...report,
                sourceRoom: localizedSourceRoom(
                  report.sourceRoom,
                  i18n.language,
                ),
              }))
            : undefined
        }
        onWithdraw={() => {
          if (!reportId) return;
          const personReports = reports[reportId];
          if (!personReports) return;
          for (const report of personReports) {
            appendChatEvent(
              reportId,
              report.scope === "person"
                ? "person-report-withdrawn"
                : "message-report-withdrawn",
              report.messageText,
            );
          }
          setReports((current) => {
            const next = { ...current };
            delete next[reportId];
            return next;
          });
          setBlockedPeople((current) =>
            current.filter((id) => id !== reportId),
          );
          setReportId(null);
        }}
      />
      <ReportConfirmationDialog
        open={reportDraft !== null}
        onClose={() => setReportDraft(null)}
        personName={reportDraft ? personLabel(reportDraft.personId) : undefined}
        report={
          reportDraft
            ? {
                ...reportDraft,
                sourceRoom: localizedSourceRoom(
                  reportDraft.sourceRoom,
                  i18n.language,
                ),
              }
            : null
        }
        onConfirm={(event) => {
          if (!reportDraft) return;
          const {
            personId,
            scope,
            messageText,
            sourceRoom,
            sourceChatId,
            sourceMember,
          } = reportDraft;
          if (event.detail === 0 && sourceChatId) {
            restoreChatFocusAfterRemoval(sourceChatId);
          }
          if (sourceMember) {
            restoreMemberFocusAfterRemoval(personId);
          }
          appendChatEvent(
            personId,
            scope === "person" ? "person-reported" : "message-reported",
            messageText,
            sourceRoom,
          );
          setReports((current) => ({
            ...current,
            [personId]: [
              ...(current[personId] ?? []),
              { scope, messageText, sourceRoom },
            ],
          }));
          removeFavoritePerson(personId);
          setReportDraft(null);
        }}
      />
    </AppShell>
  );
}
