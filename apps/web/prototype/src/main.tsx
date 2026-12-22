import {
  Fragment,
  StrictMode,
  forwardRef,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type HTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
  type SyntheticEvent,
} from "react";
import { createRoot } from "react-dom/client";
import { Avatar as DiceBearAvatar, Style } from "@dicebear/core";
import lorelei from "@dicebear/styles/lorelei.json";
import { AU, CA, DK, ES, FR, GB, KR, NO } from "country-flag-icons/react/3x2";
import { OverlayScrollbars } from "overlayscrollbars";
import RangeSlider, {
  type ReactRangeSliderInputRef,
} from "react-range-slider-input";
import "react-range-slider-input/dist/style.css";
import {
  CloseButton,
  Dialog,
  DialogBackdrop,
  DialogPanel,
  DialogTitle,
  Menu,
  MenuButton,
  MenuItem,
  MenuItems,
  Popover,
  PopoverButton,
  PopoverPanel,
  Tab,
  TabGroup,
  TabList,
  TabPanel,
  TabPanels,
} from "@headlessui/react";
import {
  ArrowLeft,
  ArrowRight,
  AtSign,
  Ban,
  Bell,
  BellOff,
  ChevronDown,
  Compass,
  FileText,
  Flame,
  Flag,
  Hash,
  Heart,
  ImagePlus,
  ListMinus,
  LogIn,
  LogOut,
  Mars,
  MessagesSquare,
  MoreHorizontal,
  NonBinary,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  Plus,
  Reply,
  Search,
  Send,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  SmilePlus,
  Star,
  UserRound,
  UserRoundPlus,
  UsersRound,
  Venus,
  X,
  type LucideIcon,
} from "lucide-react";
import { neighbour, reveal, useGridNavigation } from "../../src/gridNavigation";
import { onMessageKey } from "../../src/messageKeys";
import type { Partner } from "../../src/chat/direct";
import { splitMentions } from "../../src/chat/mentions";
import {
  PrototypeMessageInput,
  type PrototypeMessageInputHandle,
} from "./PrototypeMessageInput";
import { useRowNavigation } from "../../src/rowNavigation";
import { withContact, type LegalPageName } from "../../src/legal";
import { en as legalText } from "../../../admin/src/seed/legal/en";
import { providerIcon } from "../../src/components/ProviderIcons";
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

type ChatEvent = {
  kind:
    | "blocked"
    | "unblocked"
    | "blocked-by"
    | "unblocked-by"
    | "person-reported"
    | "message-reported"
    | "person-report-withdrawn"
    | "message-report-withdrawn";
  sentAt: string;
  afterMessage: number;
  messageText?: string;
  sourceRoom?: string;
};

type MockReport = {
  scope: "person" | "message";
  messageText?: string;
  sourceRoom?: string;
};

type ChatNotification = {
  id: string;
  kind: "message" | "mention" | "reply" | "reaction" | "request";
  label: string;
  when: string;
  messageId?: string;
  read?: boolean;
};

const notificationIcons: Record<ChatNotification["kind"], LucideIcon> = {
  message: MessagesSquare,
  mention: AtSign,
  reply: Reply,
  reaction: Heart,
  request: UserRoundPlus,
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

type MemberCategory = RoomMember["gender"] | "Moderators";
const memberCategoryIcons: Record<MemberCategory, LucideIcon> = {
  Woman: Venus,
  Man: Mars,
  "Non-binary": NonBinary,
  Other: UserRound,
  Moderators: ShieldCheck,
};
const allMemberCategories: MemberCategory[] = [
  "Woman",
  "Man",
  "Non-binary",
  "Other",
  "Moderators",
];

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

const countryFlags = {
  Australia: AU,
  Canada: CA,
  Denmark: DK,
  France: FR,
  Norway: NO,
  "South Korea": KR,
  Spain: ES,
  "United Kingdom": GB,
};

type PersonProfile = {
  age?: number;
  gender?: RoomMember["gender"];
  country: keyof typeof countryFlags;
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
        when: "Today at 6:40",
        messageId: "creative-history-399",
      },
      {
        id: "creative-reply",
        kind: "reply",
        label: "Jules replied to you",
        when: "Today at 4:59",
        messageId: "creative-history-299",
      },
      {
        id: "creative-mention",
        kind: "mention",
        label: "Jules mentioned you",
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

type Filter =
  "All" | "Unread" | "Rooms" | "People" | "Favorites" | "Blocked & reported";
const filters: Filter[] = [
  "All",
  "Unread",
  "Rooms",
  "People",
  "Favorites",
  "Blocked & reported",
];

const ScrollArea = forwardRef<
  HTMLDivElement,
  HTMLAttributes<HTMLDivElement> & {
    viewportRef?: RefObject<HTMLElement | null>;
    enabled?: boolean;
  }
>(function ScrollArea(
  { viewportRef, enabled = true, children, ...props },
  forwardedRef,
) {
  const ref = useRef<HTMLDivElement>(null);
  const setRef = useCallback(
    (element: HTMLDivElement | null) => {
      ref.current = element;
      if (typeof forwardedRef === "function") forwardedRef(element);
      else if (forwardedRef) forwardedRef.current = element;
    },
    [forwardedRef],
  );

  useLayoutEffect(() => {
    if (!enabled || !ref.current) return;
    const scrollbars = OverlayScrollbars(ref.current, {
      overflow: { x: "hidden", y: "scroll" },
      scrollbars: {
        theme: "os-theme-winkly",
        autoHide: "never",
        clickScroll: "instant",
        pointers: ["mouse", "pen"],
      },
    });
    if (viewportRef) viewportRef.current = scrollbars.elements().viewport;
    return () => {
      if (viewportRef) viewportRef.current = null;
      scrollbars.destroy();
    };
  }, [enabled, viewportRef]);

  return (
    <div ref={setRef} {...props}>
      <div className="scroll-content">{children}</div>
    </div>
  );
});

function SidebarContent({
  controls,
  children,
}: {
  controls?: ReactNode;
  children: ReactNode;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const controlsRef = useRef<HTMLDivElement>(null);
  const [compact, setCompact] = useState(false);

  useLayoutEffect(() => {
    const container = containerRef.current;
    const controlsElement = controlsRef.current;
    if (!container || !controlsElement) return;

    const update = () => {
      setCompact(container.clientHeight - controlsElement.offsetHeight < 200);
    };
    const observer = new ResizeObserver(update);
    observer.observe(container);
    observer.observe(controlsElement);
    update();
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={containerRef} className="sidebar-content">
      <ScrollArea
        className={`sidebar-scroll ${compact ? "compact" : ""}`}
        enabled={compact}
      >
        {controls && (
          <div ref={controlsRef} className="sidebar-controls">
            {controls}
          </div>
        )}
        <ScrollArea className="chat-list" enabled={!compact}>
          {children}
        </ScrollArea>
      </ScrollArea>
    </div>
  );
}

function DialogScrollArea({ children }: { children: ReactNode }) {
  const scrollbarPointer = useRef<number | null>(null);

  useEffect(() => {
    function handlePointerEnd(event: PointerEvent) {
      if (event.pointerId !== scrollbarPointer.current) return;
      // Keep scrollbar interactions from counting as outside clicks.
      if (event.type === "pointerup") event.preventDefault();
      scrollbarPointer.current = null;
    }

    window.addEventListener("pointerup", handlePointerEnd, true);
    window.addEventListener("pointercancel", handlePointerEnd, true);
    return () => {
      window.removeEventListener("pointerup", handlePointerEnd, true);
      window.removeEventListener("pointercancel", handlePointerEnd, true);
    };
  }, []);

  return (
    <ScrollArea
      className="profile-dialog-scroll"
      onPointerDownCapture={(event) => {
        if (
          event.target instanceof Element &&
          event.target.closest(".os-scrollbar")
        ) {
          scrollbarPointer.current = event.pointerId;
        }
      }}
    >
      {children}
    </ScrollArea>
  );
}

function PrototypeSignIn({
  onClose,
  onSignIn,
  onLegal,
  room,
  claimName,
  initialView = "options",
}: {
  onClose: () => void;
  onSignIn: (guestName?: string) => void;
  onLegal: (page: LegalPageName) => void;
  room?: DiscoverRoom | null;
  claimName?: string | null;
  initialView?: "options" | "signup";
}) {
  const [view, setView] = useState<"options" | "login" | "signup">(initialView);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [displayName, setDisplayName] = useState("");
  function changeView(next: typeof view) {
    setView(next);
    setPassword("");
    setConfirmation("");
    setError("");
  }
  return (
    <Dialog open onClose={onClose} className="profile-dialog">
      <DialogBackdrop className="profile-backdrop" />
      <DialogScrollArea>
        <DialogPanel className="profile-panel auth-panel">
          <CloseButton className="dialog-close" aria-label="Close">
            <X size={20} aria-hidden="true" />
          </CloseButton>
          <DialogTitle>
            {claimName
              ? "Claim account"
              : view === "signup"
                ? "Create an account"
                : view === "login"
                  ? "Sign in"
                  : room
                    ? "Join room"
                    : "Sign in"}
          </DialogTitle>
          {view === "signup" && !claimName && (
            <p>
              Create your account with Google, Facebook, or a username and
              password.
            </p>
          )}
          {claimName && (
            <p>
              Keep your guest identity, {claimName}, by adding a local login or
              connecting a provider.
            </p>
          )}
          {room && <p className="auth-room-name">{room.name}</p>}
          <div className="auth-providers">
            {view === "options" && (
              <button
                type="button"
                onClick={() => changeView(claimName ? "signup" : "login")}
              >
                <LogIn size={22} aria-hidden="true" />
                {claimName ? "Local login" : "Login"}
              </button>
            )}
            {(["google", "facebook"] as const).map((provider) => {
              const Icon = providerIcon(provider);
              const name = provider === "google" ? "Google" : "Facebook";
              return (
                <button
                  key={provider}
                  type="button"
                  aria-label={`${claimName ? "Connect" : "Continue with"} ${name}`}
                  onClick={() => onSignIn()}
                >
                  <Icon className="auth-provider-icon" aria-hidden="true" />
                  {name}
                </button>
              );
            })}
          </div>
          {!claimName && view === "options" && (
            <>
              <div className="auth-divider">or join anonymously</div>
              <form
                className="auth-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  const name = displayName.trim();
                  if (!name) {
                    setError("Enter a display name.");
                    return;
                  }
                  onSignIn(name);
                }}
              >
                <label>
                  Display name
                  <input
                    autoComplete="off"
                    required
                    value={displayName}
                    onChange={(event) => {
                      setDisplayName(event.target.value);
                      setError("");
                    }}
                  />
                </label>
                {error && (
                  <p className="auth-error" role="alert">
                    {error}
                  </p>
                )}
                <button className="auth-submit" type="submit">
                  <UserRound size={18} aria-hidden="true" />
                  Join as guest
                </button>
              </form>
            </>
          )}
          {view !== "options" && (
            <>
              <div className="auth-divider">
                {view === "signup" ? "or use a username and password" : "or"}
              </div>
              <form
                className="auth-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (view === "signup" && password !== confirmation) {
                    setError("Passwords do not match.");
                    return;
                  }
                  onSignIn();
                }}
              >
                <label>
                  {view === "signup" ? "Username" : "Username or email"}
                  <input name="username" autoComplete="off" required />
                </label>
                <label>
                  Password
                  <input
                    type="password"
                    autoComplete="new-password"
                    required
                    value={password}
                    onChange={(event) => {
                      setPassword(event.target.value);
                      setError("");
                    }}
                  />
                </label>
                {view === "signup" && (
                  <>
                    <label>
                      Confirm password
                      <input
                        type="password"
                        autoComplete="new-password"
                        required
                        value={confirmation}
                        onChange={(event) => {
                          setConfirmation(event.target.value);
                          setError("");
                        }}
                      />
                    </label>
                    <label className="auth-terms">
                      <input type="checkbox" required />
                      <span>
                        I am 18 or older and accept the{" "}
                        <button type="button" onClick={() => onLegal("terms")}>
                          Terms of use
                        </button>{" "}
                        and{" "}
                        <button
                          type="button"
                          onClick={() => onLegal("privacy")}
                        >
                          Privacy policy
                        </button>
                        .
                      </span>
                    </label>
                  </>
                )}
                {error && (
                  <p className="auth-error" role="alert">
                    {error}
                  </p>
                )}
                <button className="auth-submit" type="submit">
                  {view === "signup" ? (
                    <UserRoundPlus size={18} aria-hidden="true" />
                  ) : (
                    <LogIn size={18} aria-hidden="true" />
                  )}
                  {claimName
                    ? "Claim account"
                    : view === "signup"
                      ? "Create account"
                      : "Sign in"}
                </button>
              </form>
            </>
          )}
          {!claimName && (
            <div className="auth-switch">
              {view === "signup" ? (
                <div className="auth-switch-account">
                  <span>Already have an account?</span>
                  <button type="button" onClick={() => changeView("login")}>
                    Sign in
                  </button>
                </div>
              ) : (
                <div className="auth-switch-account">
                  <span>Don't have an account?</span>
                  <button type="button" onClick={() => changeView("signup")}>
                    Sign up
                  </button>
                </div>
              )}
              {view !== "options" && (
                <button
                  type="button"
                  className="auth-guest-option"
                  onClick={() => changeView("options")}
                >
                  Continue without an account
                </button>
              )}
            </div>
          )}
        </DialogPanel>
      </DialogScrollArea>
    </Dialog>
  );
}

function SiteLinksMenu({
  onNavigate,
}: {
  onNavigate: (page: LegalPageName) => void;
}) {
  return (
    <Menu>
      <MenuButton className="header-control" aria-label="Site links">
        <svg
          width="21"
          height="21"
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden="true"
        >
          {[5, 12, 19].flatMap((cx) =>
            [5, 12, 19].map((cy) => (
              <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="2.3" />
            )),
          )}
        </svg>
      </MenuButton>
      <MenuItems
        as={ScrollArea}
        anchor="bottom end"
        className="dropdown-panel message-menu profile-menu"
      >
        {(
          [
            { page: "terms", Icon: FileText },
            { page: "privacy", Icon: ShieldCheck },
          ] as const
        ).map(({ page, Icon }) => (
          <MenuItem key={page}>
            {({ close }) => (
              <a
                href={`/${page}`}
                onClick={(event) => {
                  if (
                    event.button !== 0 ||
                    event.metaKey ||
                    event.ctrlKey ||
                    event.shiftKey ||
                    event.altKey
                  ) {
                    return;
                  }
                  event.preventDefault();
                  close();
                  onNavigate(page);
                }}
              >
                <Icon size={18} aria-hidden="true" />
                {legalText[page].title}
              </a>
            )}
          </MenuItem>
        ))}
      </MenuItems>
    </Menu>
  );
}

function MenuPointerDismissal({
  open,
  buttonRef,
  itemsRef,
}: {
  open: boolean;
  buttonRef: RefObject<HTMLButtonElement | null>;
  itemsRef: RefObject<HTMLDivElement | null>;
}) {
  useEffect(() => {
    if (!open) return;
    let startedOutside = false;
    function onPointerDown(event: PointerEvent) {
      const target = event.target;
      startedOutside =
        target instanceof Node &&
        !buttonRef.current?.contains(target) &&
        !itemsRef.current?.contains(target);
    }
    function onPointerUp() {
      if (!startedOutside) return;
      startedOutside = false;
      const button = buttonRef.current;
      // Headless UI also restores focus when clicking a non-focusable target.
      requestAnimationFrame(() => {
        if (
          button?.getAttribute("aria-expanded") === "false" &&
          button.ownerDocument.activeElement === button
        ) {
          button.blur();
        }
      });
    }
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("pointerup", onPointerUp, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("pointerup", onPointerUp, true);
    };
  }, [open, buttonRef, itemsRef]);
  return null;
}

function ActionMenu({
  name,
  content,
  listButton,
  alignEnd,
  tabIndex,
  buttonClassName,
  children,
}: {
  name: string;
  content: ReactNode;
  listButton?: boolean;
  alignEnd?: boolean;
  tabIndex?: number;
  buttonClassName?: string;
  children: ReactNode;
}) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const itemsRef = useRef<HTMLDivElement>(null);
  return (
    <Menu>
      {({ open }) => (
        <>
          <MenuPointerDismissal
            open={open}
            buttonRef={buttonRef}
            itemsRef={itemsRef}
          />
          <MenuButton
            ref={buttonRef}
            className={
              buttonClassName ??
              (listButton ? "chat-list-actions" : "person-avatar-button")
            }
            tabIndex={tabIndex}
            aria-label={`Actions for ${name}`}
          >
            {content}
          </MenuButton>
          <MenuItems
            as={ScrollArea}
            ref={itemsRef}
            anchor={alignEnd ? "bottom end" : "bottom start"}
            className="dropdown-panel message-menu"
          >
            {children}
          </MenuItems>
        </>
      )}
    </Menu>
  );
}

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

const emojiOptions = [
  ["😀", "grinning face"],
  ["😃", "smiley face"],
  ["😄", "smiling face"],
  ["😁", "beaming face"],
  ["😆", "laughing"],
  ["😅", "smile with sweat"],
  ["🤣", "rolling on the floor laughing"],
  ["😂", "tears of joy"],
  ["🙂", "slightly smiling face"],
  ["😉", "winking face"],
  ["😊", "smiling face with smiling eyes"],
  ["😍", "heart eyes"],
  ["🥰", "smiling face with hearts"],
  ["😘", "blowing a kiss"],
  ["😎", "sunglasses"],
  ["🤔", "thinking"],
  ["😢", "crying"],
  ["😭", "loudly crying"],
  ["😮", "surprised"],
  ["🥳", "celebrating"],
  ["❤️", "red heart"],
  ["💜", "purple heart"],
  ["👍", "thumbs up"],
  ["👋", "waving hand"],
  ["🙌", "raising hands"],
  ["👏", "clapping hands"],
  ["✨", "sparkles"],
  ["🎉", "party popper"],
  ["☕", "coffee"],
  ["🌸", "flower"],
  ["🌈", "rainbow"],
  ["🔥", "fire"],
];
const gifExamples = ["Hello!", "Happy dance", "High five", "Thank you"];

function AttachmentPicker({ onEmoji }: { onEmoji: (emoji: string) => void }) {
  const [emojiQuery, setEmojiQuery] = useState("");
  const [gifQuery, setGifQuery] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const emojis = emojiOptions.filter(([, name]) =>
    name.toLowerCase().includes(emojiQuery.trim().toLowerCase()),
  );
  const gifs = gifExamples.filter((name) =>
    name.toLowerCase().includes(gifQuery.trim().toLowerCase()),
  );

  return (
    <Popover className="attachment-picker">
      <PopoverButton className="attachment-button" aria-label="Add attachments">
        <Plus size={21} aria-hidden="true" />
      </PopoverButton>
      <PopoverPanel
        anchor="top start"
        className="dropdown-panel attachment-panel"
        role="dialog"
        aria-label="Add attachments"
        onKeyDown={(event) => {
          if (
            event.key === "Enter" &&
            event.target instanceof HTMLInputElement
          ) {
            event.preventDefault();
          }
        }}
      >
        {({ close }) => (
          <TabGroup className="attachment-tabs">
            <TabList
              className="attachment-tab-list"
              aria-label="Attachment type"
            >
              <Tab>Emoji</Tab>
              <Tab>Image</Tab>
              <Tab>GIF</Tab>
              <Tab>YouTube</Tab>
            </TabList>
            <TabPanels className="attachment-tab-panels">
              <TabPanel className="attachment-tab-panel">
                <label className="sr-only" htmlFor="emoji-search">
                  Search emoji
                </label>
                <input
                  id="emoji-search"
                  type="search"
                  value={emojiQuery}
                  onChange={(event) => setEmojiQuery(event.target.value)}
                  placeholder="Search emoji"
                />
                <ScrollArea className="emoji-grid">
                  {emojis.map(([emoji, name]) => (
                    <button
                      key={name}
                      type="button"
                      aria-label={`Add ${name}`}
                      onClick={() => {
                        onEmoji(emoji);
                        close();
                      }}
                    >
                      {emoji}
                    </button>
                  ))}
                  {emojis.length === 0 && (
                    <p className="picker-empty">No emoji found.</p>
                  )}
                </ScrollArea>
              </TabPanel>
              <TabPanel className="attachment-tab-panel">
                <button type="button" className="image-drop-zone">
                  <ImagePlus size={32} aria-hidden="true" />
                  <strong>Drag an image here</strong>
                  <span>or click to choose a file</span>
                </button>
              </TabPanel>
              <TabPanel className="attachment-tab-panel">
                <label className="sr-only" htmlFor="gif-search">
                  Search GIFs
                </label>
                <input
                  id="gif-search"
                  type="search"
                  value={gifQuery}
                  onChange={(event) => setGifQuery(event.target.value)}
                  placeholder="Search GIFs"
                />
                <ScrollArea className="gif-grid" aria-label="GIFs">
                  {gifs.map((name, index) => (
                    <div
                      key={name}
                      className={`gif-example gif-example-${index % 4}`}
                    >
                      {name}
                    </div>
                  ))}
                  {gifs.length === 0 && (
                    <p className="picker-empty">No GIFs found.</p>
                  )}
                </ScrollArea>
              </TabPanel>
              <TabPanel className="attachment-tab-panel">
                <label className="video-label" htmlFor="video-url">
                  YouTube link
                </label>
                <input
                  id="video-url"
                  type="text"
                  inputMode="url"
                  value={videoUrl}
                  onChange={(event) => setVideoUrl(event.target.value)}
                  placeholder="https://www.youtube.com/watch?v=..."
                />
              </TabPanel>
            </TabPanels>
          </TabGroup>
        )}
      </PopoverPanel>
    </Popover>
  );
}

function statusColor(status: string) {
  return status === "Active now"
    ? "online"
    : status === "Offline"
      ? "offline"
      : "inactive";
}

function FavoriteTag() {
  return (
    <span
      className="favorite-tag"
      role="img"
      aria-label="Favorite"
      title="Favorite"
    >
      <Star size={14} aria-hidden="true" />
    </span>
  );
}

function MutedTag() {
  return (
    <span
      className="muted-tag"
      role="img"
      aria-label="Notifications off"
      title="Notifications off"
    >
      <BellOff size={14} aria-hidden="true" />
    </span>
  );
}

function AgeFilter({
  value,
  onChange,
}: {
  value: [number, number];
  onChange: (value: [number, number]) => void;
}) {
  const sliderRef = useRef<ReactRangeSliderInputRef>(null);

  useLayoutEffect(() => {
    const slider = sliderRef.current;
    if (!slider) return;
    slider.thumb.lower.setAttribute("aria-valuemax", String(value[1]));
    slider.thumb.upper.setAttribute("aria-valuemin", String(value[0] + 2));
    slider.thumb.upper.setAttribute("aria-valuemax", "80");
    slider.thumb.upper.setAttribute("aria-valuenow", String(value[1] + 2));
    slider.thumb.upper.setAttribute("aria-valuetext", String(value[1] + 2));
  }, [value]);

  return (
    <div
      className="age-filters"
      onKeyDownCapture={(event) => {
        if (!(event.target instanceof HTMLElement)) return;
        const lower = event.target.hasAttribute("data-lower");
        const upper = event.target.hasAttribute("data-upper");
        if (!lower && !upper) return;
        const direction =
          event.key === "ArrowRight" || event.key === "ArrowUp"
            ? 1
            : event.key === "ArrowLeft" || event.key === "ArrowDown"
              ? -1
              : 0;
        if (!direction && event.key !== "Home" && event.key !== "End") return;
        event.preventDefault();
        event.stopPropagation();
        if (lower) {
          const next =
            event.key === "Home"
              ? 18
              : event.key === "End"
                ? value[1]
                : value[0] + direction;
          onChange([Math.max(18, Math.min(value[1], next)), value[1]]);
        } else {
          const next =
            event.key === "Home"
              ? value[0]
              : event.key === "End"
                ? 78
                : value[1] + direction;
          onChange([value[0], Math.max(value[0], Math.min(78, next))]);
        }
      }}
    >
      <div className="age-filter-label">
        <span>Age</span>
        <span>
          {value[0]}–{value[1] + 2}
        </span>
      </div>
      <RangeSlider
        ref={sliderRef}
        min={18}
        max={78}
        step={1}
        value={value}
        ariaLabel={["Minimum age", "Maximum age"]}
        rangeSlideDisabled
        onInput={onChange}
      />
    </div>
  );
}

function SafetyTags({
  blocked,
  reported,
}: {
  blocked: boolean;
  reported: boolean;
}) {
  return (
    <>
      {blocked && (
        <span
          className="blocked-tag"
          role="img"
          aria-label="Blocked"
          title="Blocked"
        >
          <Ban size={14} aria-hidden="true" />
        </span>
      )}
      {reported && (
        <span
          className="reported-tag"
          role="img"
          aria-label="Reported and blocked"
          title="Reported and blocked"
        >
          <Flag size={14} aria-hidden="true" />
        </span>
      )}
    </>
  );
}

function Avatar({ chat, small = false }: { chat: Chat; small?: boolean }) {
  return (
    <span
      className={`avatar ${chat.color} ${small ? "avatar-small" : ""}`}
      data-room-theme={chatRoomTheme(chat)}
      aria-hidden="true"
    >
      {chat.kind === "room" ? (
        <Hash size={small ? 15 : 21} />
      ) : (
        <img src={personAvatar(chat.name, chat.id)} alt="" />
      )}
      {chat.kind === "person" && (
        <span className={`status-dot ${statusColor(chat.status)}`} />
      )}
    </span>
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

function MessageText({
  text,
  people,
}: {
  text: string;
  people?: { id: string; name: string }[];
}) {
  return splitMentions(text, mentionIdentities).map((piece, index) => {
    if (typeof piece === "string") return piece;
    const label = people
      ? personLabelAmong(personById(piece.mention.guestId), people)
      : personLabel(piece.mention.guestId);
    return (
      <span
        key={index}
        className="message-mention"
        data-mention-id={piece.mention.guestId}
        title={label}
      >
        @{label}
      </span>
    );
  });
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
    <span className="message-quote">
      <span className="message-avatar message-quote-avatar" aria-hidden="true">
        <img src={personAvatar(reply.avatarName, reply.authorId)} alt="" />
      </span>
      <span className="message-quote-copy">
        <span className="message-quote-author">
          <span className="sr-only">Replying to </span>
          {replyAuthorLabel(reply, people)}
        </span>
        <span className="message-quote-text">
          <MessageText text={reply.text} people={people} />
        </span>
      </span>
    </span>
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
  | { view: "legal"; page: LegalPageName }
  | { view: "room"; id: string; people: boolean }
  | { view: "person"; id: string };

function readPrototypeRoute(): PrototypeRoute {
  const path = window.location.pathname;
  if (path === "/" || path === "/rooms") return { view: "rooms" };
  if (path === "/chats") return { view: "chats" };
  if (path === "/terms" || path === "/privacy") {
    return { view: "legal", page: path === "/terms" ? "terms" : "privacy" };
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

function navigatePrototype(path: string) {
  if (window.location.pathname !== path)
    window.history.pushState(null, "", path);
}

function currentTimestamp() {
  return new Date().toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function relativeTime(timestamp: number, now: number) {
  const minutes = Math.floor(Math.max(0, now - timestamp) / 60_000);
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} d ago`;
  return new Date(timestamp).toLocaleDateString();
}

function ConversationEvent({
  event,
  name,
}: {
  event: ChatEvent;
  name: string;
}) {
  const labels: Record<ChatEvent["kind"], string> = {
    blocked: `You blocked ${name}.`,
    unblocked: `You unblocked ${name}.`,
    "blocked-by": `${name} blocked you.`,
    "unblocked-by": `${name} unblocked you.`,
    "person-reported": `You reported and blocked ${name}.`,
    "message-reported": `You reported a message from ${name} and blocked them.`,
    "person-report-withdrawn": `You withdrew your report about ${name} and unblocked them.`,
    "message-report-withdrawn": `You withdrew your report about a message from ${name} and unblocked them.`,
  };
  const isReport = event.kind.includes("report");
  return (
    <div className="conversation-event">
      {isReport ? (
        <Flag size={15} aria-hidden="true" />
      ) : (
        <Ban size={15} aria-hidden="true" />
      )}
      <div>
        <p>{labels[event.kind]}</p>
        {event.sourceRoom && (
          <p className="conversation-event-source">
            From general chat: {event.sourceRoom}
          </p>
        )}
        {event.messageText && <blockquote>{event.messageText}</blockquote>}
        <span>{event.sentAt}</span>
      </div>
    </div>
  );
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
  try {
    const stored = sessionStorage.getItem(sessionKey);
    if (stored === null) return { ...loggedOut, signedIn: true };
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
      return {
        signedIn: value.signedIn,
        guestName: value.guestName,
        accountDisplayName: value.accountDisplayName,
      };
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

function App() {
  const [initialSession] = useState(readSession);
  const [signedIn, setSignedIn] = useState(initialSession.signedIn);
  const [guestName, setGuestName] = useState(initialSession.guestName);
  const [accountDisplayName, setAccountDisplayName] = useState(
    initialSession.accountDisplayName,
  );
  useEffect(() => {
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
  }, [signedIn, guestName, accountDisplayName]);
  const [requestedRoute] = useState(readPrototypeRoute);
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
  const [signInOpen, setSignInOpen] = useState<false | "options" | "signup">(
    pendingRoom !== null ? "options" : false,
  );
  useEffect(() => {
    if (
      !initialSession.signedIn &&
      requestedRoute.view !== "legal" &&
      requestedRoute.view !== "rooms"
    ) {
      window.history.replaceState(null, "", "/");
    } else if (window.location.pathname === "/rooms") {
      window.history.replaceState(null, "", "/");
    }
  }, [initialSession.signedIn, requestedRoute]);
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
  const [legalPage, setLegalPage] = useState<LegalPageName | null>(
    initialRoute.view === "legal" ? initialRoute.page : null,
  );
  const [filter, setFilter] = useState<Filter>("All");
  const [focusedFilter, setFocusedFilter] = useState<Filter | null>(null);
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
  const sidebarHidden = mobileViewport ? mobileChat : sidebarCollapsed;
  useEffect(() => {
    const media = window.matchMedia("(max-width: 700px)");
    const update = () => setMobileViewport(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  const [membersOpen, setMembersOpen] = useState(
    initialRoute.view === "room" && initialRoute.people,
  );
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
  const [reports, setReports] = useState<Record<string, MockReport[]>>({
    e8r4p6w1: [{ scope: "person" }],
  });
  const reportedPeople = Object.keys(reports);
  const [profileId, setProfileId] = useState<string | null>(null);
  const [reportId, setReportId] = useState<string | null>(null);
  const [reportDraft, setReportDraft] = useState<
    | ({
        personId: string;
        sourceChatId?: string;
        sourceMember?: boolean;
      } & MockReport)
    | null
  >(null);
  const messagesRef = useRef<HTMLElement>(null);
  const conversationRef = useRef<HTMLElement>(null);
  const composerRef = useRef<PrototypeMessageInputHandle>(null);
  const messageSearchRef = useRef<HTMLInputElement>(null);
  const messageSearchButtonRef = useRef<HTMLButtonElement>(null);
  const notificationButtonRef = useRef<HTMLButtonElement>(null);
  const membersToggleRef = useRef<HTMLButtonElement>(null);
  const focusChatAfterMemberOpen = useRef(false);
  const chatListRef = useRef<HTMLDivElement>(null);
  const memberListRef = useRef<HTMLDivElement>(null);
  const memberCategoryKeys = useGridNavigation();
  const selected =
    chats.find((chat) => chat.id === selectedId) ?? initialChats[0];
  const selectedLabel =
    selected.kind === "person" ? personLabel(selected.id) : selected.name;
  const profile = profileId ? personProfiles[profileId] : undefined;
  const profileName =
    profileId === "n7q2f6d4"
      ? accountDisplayName
      : profileId
        ? personById(profileId).name
        : null;
  const CountryFlag = profile ? countryFlags[profile.country] : undefined;
  const profileMember = profileId
    ? Object.values(roomMembers)
        .flat()
        .find((member) => member.id === profileId)
    : undefined;
  const profileAge = profileId ? personAge(profileId) : undefined;
  const profileGender = profileMember?.gender ?? profile?.gender;
  const GenderIcon = profileGender
    ? memberCategoryIcons[profileGender]
    : undefined;
  const profileStatus = chats.find(
    (chat) => chat.kind === "person" && chat.id === profileId,
  )?.status;
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    if (initialRoute.view === "person") {
      const path = personPath(initialRoute.id);
      if (window.location.pathname !== path) {
        window.history.replaceState(null, "", path);
      }
    }
  }, [initialRoute]);
  useEffect(() => {
    function onPopState() {
      const route = readPrototypeRoute();
      if (!signedIn && (route.view === "room" || route.view === "person")) {
        window.history.replaceState(null, "", "/");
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
        window.location.pathname !== personPath(route.id)
      ) {
        window.history.replaceState(null, "", personPath(route.id));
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
        if (window.location.pathname === "/rooms") {
          window.history.replaceState(null, "", "/");
        }
        setShowRooms(true);
        setMembersOpen(false);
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
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [chats, signedIn]);
  useEffect(() => {
    const tablet = window.matchMedia(
      "(min-width: 701px) and (max-width: 950px)",
    );
    const update = () => {
      if (
        tablet.matches &&
        membersOpen &&
        !showRooms &&
        selected.kind === "room"
      ) {
        setSidebarCollapsed(true);
      }
    };
    update();
    tablet.addEventListener("change", update);
    return () => tablet.removeEventListener("change", update);
  }, [membersOpen, showRooms, selected.kind]);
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
  const [selectedRoomCategory, selectedRoomTitle] =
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
        matchesFilter &&
        chat.name.toLowerCase().includes(query.trim().toLowerCase())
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
  const chatStopId = visibleChats.some((chat) => chat.id === focusedChatId)
    ? focusedChatId
    : (visibleChats.find((chat) => chat.id === selectedId)?.id ??
      visibleChats[0]?.id);

  function onFilterKey(event: KeyboardEvent<HTMLElement>) {
    if (
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      !(event.target instanceof HTMLButtonElement) ||
      ![
        "ArrowLeft",
        "ArrowRight",
        "ArrowUp",
        "ArrowDown",
        "Home",
        "End",
      ].includes(event.key)
    )
      return;
    event.preventDefault();
    const items = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>("button"),
    );
    const target = neighbour(items, event.target, event.key);
    if (target) {
      target.focus();
      reveal(target);
    }
  }

  function onListKey(event: KeyboardEvent<HTMLDivElement>) {
    if (
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      !(event.target instanceof HTMLElement) ||
      !event.currentTarget.contains(event.target)
    )
      return;
    const row = event.target.closest<HTMLElement>(".chat-list-item");
    if (!row) return;
    if (event.key === "Tab") {
      if (event.target.matches(".chat-list-actions")) {
        row.querySelector<HTMLElement>(".chat-row")?.focus();
      }
      return;
    }
    if (event.shiftKey) return;
    const rows = Array.from(
      event.currentTarget.querySelectorAll<HTMLElement>(".chat-list-item"),
    ).filter((item) => item.querySelector(".chat-row:not(:disabled)"));
    const index = rows.indexOf(row);
    if (index < 0) return;
    let target: HTMLElement | null | undefined;
    if (event.key === "ArrowRight") {
      target = row.querySelector<HTMLElement>(".chat-list-actions");
    } else if (event.key === "ArrowLeft") {
      target = row.querySelector<HTMLElement>(".chat-row");
    } else if (["ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) {
      const next =
        event.key === "Home"
          ? 0
          : event.key === "End"
            ? rows.length - 1
            : index + (event.key === "ArrowUp" ? -1 : 1);
      target =
        rows[
          Math.max(0, Math.min(next, rows.length - 1))
        ]?.querySelector<HTMLElement>(".chat-row");
    } else {
      return;
    }
    event.preventDefault();
    if (target) {
      target.focus();
      reveal(target);
    }
  }

  function openChat(id: string, newChat?: Chat, roomPeople = membersOpen) {
    const chat = chats.find((item) => item.id === id) ?? newChat;
    if (!chat) {
      console.error(`Unknown chat: ${id}`);
      return;
    }
    navigatePrototype(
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

  function enterRoom(room: DiscoverRoom) {
    const newChat = newRoomChat(room);
    if (!chats.some((chat) => chat.id === room.id)) {
      setChats((current) => [...current, newChat]);
    }
    openChat(room.id, newChat);
  }

  function openRooms() {
    navigatePrototype("/");
    setLegalPage(null);
    setShowRooms(true);
    setMobileChat(true);
    setMembersOpen(false);
  }

  function openLegalPage(page: LegalPageName) {
    navigatePrototype(`/${page}`);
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
      const target = [next, previous, membersToggleRef.current].find(
        (element) => element?.isConnected,
      );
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

  function removeChatAction(chatId: string) {
    if (
      favorites.includes(chatId) ||
      favoriteRooms.includes(chatId) ||
      blockedPeople.includes(chatId) ||
      reportedPeople.includes(chatId)
    ) {
      return null;
    }
    return (
      <MenuItem>
        <button
          type="button"
          onClick={(event) => {
            if (event.detail === 0 && filter === "All") {
              restoreChatFocusAfterRemoval(chatId);
            }
            setRemovedChats((current) =>
              current.includes(chatId) ? current : [...current, chatId],
            );
          }}
        >
          <ListMinus size={18} aria-hidden="true" />
          Remove
        </button>
      </MenuItem>
    );
  }

  function notificationsOff(chatId: string) {
    return (
      mutedChats.includes(chatId) ||
      blockedPeople.includes(chatId) ||
      reportedPeople.includes(chatId)
    );
  }

  function notificationAction(chatId: string) {
    if (blockedPeople.includes(chatId) || reportedPeople.includes(chatId)) {
      return null;
    }
    return (
      <MenuItem>
        <button
          type="button"
          onClick={() =>
            setMutedChats((current) =>
              current.includes(chatId)
                ? current.filter((id) => id !== chatId)
                : [...current, chatId],
            )
          }
        >
          <Bell
            size={18}
            aria-hidden="true"
            fill={notificationsOff(chatId) ? "none" : "currentColor"}
          />
          {notificationsOff(chatId)
            ? "Turn on notifications"
            : "Turn off notifications"}
        </button>
      </MenuItem>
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
      buttonClassName?: string;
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
      <ActionMenu
        name={options?.name ?? personLabel(personId)}
        content={content}
        listButton={options?.listButton}
        alignEnd={
          options?.alignEnd ?? (options?.listButton && Boolean(sourceRoom))
        }
        tabIndex={options?.tabIndex}
        buttonClassName={options?.buttonClassName}
      >
        <MenuItem>
          <button type="button" onClick={() => setProfileId(personId)}>
            <UserRound size={18} aria-hidden="true" />
            View profile
          </button>
        </MenuItem>
        {!blocked && (
          <MenuItem>
            <button
              type="button"
              onClick={(event) => {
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
            >
              <Star
                size={18}
                aria-hidden="true"
                fill={favorite ? "currentColor" : "none"}
              />
              {favorite ? "Remove favorite" : "Add favorite"}
            </button>
          </MenuItem>
        )}
        {notificationAction(personId)}
        {hasChat && removeChatAction(personId)}
        {reported ? (
          <MenuItem>
            <button type="button" onClick={() => setReportId(personId)}>
              <Flag size={18} aria-hidden="true" fill="currentColor" />
              View report
            </button>
          </MenuItem>
        ) : (
          <>
            <MenuItem>
              <button
                type="button"
                onClick={(event) => {
                  if (event.detail === 0 && options?.chatId) {
                    restoreChatFocusAfterRemoval(options.chatId);
                  }
                  if (options?.sourceMember) {
                    restoreMemberFocusAfterRemoval(personId);
                  }
                  changeBlocked(personId, !blocked, sourceRoom);
                }}
              >
                <Ban
                  size={18}
                  aria-hidden="true"
                  fill={blocked ? "currentColor" : "none"}
                  fillOpacity={0.25}
                />
                {blocked ? "Unblock" : "Block"}
              </button>
            </MenuItem>
            <MenuItem>
              <button
                type="button"
                onClick={() =>
                  setReportDraft({
                    personId,
                    scope: "person",
                    sourceRoom,
                    sourceChatId: options?.chatId,
                    sourceMember: options?.sourceMember,
                  })
                }
              >
                <Flag size={18} aria-hidden="true" fill="none" />
                Report person
              </button>
            </MenuItem>
          </>
        )}
      </ActionMenu>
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
    <div className={`app-shell ${signedIn ? "" : "signed-out"}`}>
      <header className="site-header" role="banner" aria-label="Winkly">
        <div className="header-group">
          {signedIn && (
            <button
              type="button"
              className="header-control chats-toggle"
              aria-label={sidebarHidden ? "Expand chats" : "Collapse chats"}
              aria-controls="chat-sidebar"
              aria-expanded={!sidebarHidden}
              onClick={() => {
                if (mobileViewport) {
                  navigatePrototype(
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
                  setSidebarCollapsed(false);
                  setMembersOpen(false);
                  return;
                }
                if (
                  sidebarCollapsed &&
                  membersOpen &&
                  window.matchMedia("(min-width: 701px) and (max-width: 950px)")
                    .matches
                ) {
                  setMembersOpen(false);
                  if (!showRooms && selected.kind === "room") {
                    navigatePrototype(roomPath(selected.id));
                  }
                }
                setSidebarCollapsed((collapsed) => !collapsed);
              }}
            >
              {sidebarHidden ? (
                <PanelLeftOpen size={21} aria-hidden="true" />
              ) : (
                <PanelLeftClose size={21} aria-hidden="true" />
              )}
            </button>
          )}
          <a
            href="/"
            className="brand-link"
            aria-label="Winkly home"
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
              navigatePrototype("/");
              setLegalPage(null);
              setShowRooms(true);
              setMobileChat(true);
              setMembersOpen(false);
            }}
          >
            <span className="brand-mark">
              <MessagesSquare size={24} aria-hidden="true" />
            </span>
            <span className="brand-name">Winkly</span>
          </a>
        </div>
        <div className="header-group">
          <SiteLinksMenu onNavigate={openLegalPage} />
          {signedIn ? (
            <>
              <Popover className="header-popover">
                <PopoverButton
                  ref={notificationButtonRef}
                  className="header-control notification-button"
                  aria-label="Notifications"
                  aria-describedby={
                    notificationCount > 0 ? "notification-total" : undefined
                  }
                >
                  <Bell
                    size={21}
                    fill={notificationCount > 0 ? "currentColor" : "none"}
                  />
                  {notificationCount > 0 && (
                    <span
                      id="notification-total"
                      className="notification-count notification-badge"
                    >
                      {notificationCount > 10 ? "10+" : notificationCount}
                      <span className="sr-only">
                        {" "}
                        unread{" "}
                        {notificationCount === 1
                          ? "notification"
                          : "notifications"}
                      </span>
                    </span>
                  )}
                </PopoverButton>
                <PopoverPanel
                  as={ScrollArea}
                  anchor="bottom end"
                  className="dropdown-panel header-panel"
                >
                  {({ close }) => (
                    <>
                      <h2>Notifications</h2>
                      {notificationGroups.length === 0 ? (
                        <p>No notifications yet.</p>
                      ) : (
                        <ul className="notification-list">
                          {notificationGroups.map(({ chat, items }) => {
                            const expandable = items.length > 1;
                            const unreadCount = items.filter(
                              (item) => !item.read,
                            ).length;
                            const expanded = expandedNotifications.includes(
                              chat.id,
                            );
                            return (
                              <li key={chat.id}>
                                <div
                                  className="notification-row"
                                  data-read={unreadCount === 0 || undefined}
                                >
                                  <button
                                    type="button"
                                    className="notification-chat"
                                    aria-expanded={
                                      expandable ? expanded : undefined
                                    }
                                    aria-controls={
                                      expandable
                                        ? `notification-group-${chat.id}`
                                        : undefined
                                    }
                                    onClick={() => {
                                      if (expandable) {
                                        setExpandedNotifications((current) =>
                                          expanded
                                            ? current.filter(
                                                (id) => id !== chat.id,
                                              )
                                            : [...current, chat.id],
                                        );
                                      } else {
                                        openNotification(chat, items[0]);
                                        close();
                                      }
                                    }}
                                  >
                                    <Avatar chat={chat} small />
                                    <span className="notification-chat-copy">
                                      <span className="notification-chat-name">
                                        {chat.kind === "person"
                                          ? personLabel(chat.id)
                                          : chat.name}
                                      </span>
                                      <span
                                        className="notification-preview"
                                        title={items[0].label}
                                      >
                                        {items[0].label}
                                      </span>
                                    </span>
                                    {unreadCount > 1 ? (
                                      <span
                                        className="notification-count"
                                        aria-label={`${unreadCount} unread notifications`}
                                      >
                                        {unreadCount}
                                      </span>
                                    ) : (
                                      <span className="notification-status">
                                        {unreadCount ? "Unread" : "Read"}
                                      </span>
                                    )}
                                    {expandable && (
                                      <ChevronDown
                                        size={16}
                                        className="notification-expand"
                                        aria-hidden="true"
                                      />
                                    )}
                                  </button>
                                  {!expandable && (
                                    <button
                                      type="button"
                                      className="notification-dismiss"
                                      aria-label={`Dismiss ${items[0].label} from ${chat.name}`}
                                      onClick={() =>
                                        dismissNotification(
                                          chat.id,
                                          items[0].id,
                                        )
                                      }
                                    >
                                      <X size={16} aria-hidden="true" />
                                    </button>
                                  )}
                                </div>
                                {expandable && (
                                  <ul
                                    id={`notification-group-${chat.id}`}
                                    className="notification-details"
                                    hidden={!expanded}
                                  >
                                    {items.map((notification) => {
                                      const Icon =
                                        notificationIcons[notification.kind];
                                      const messageText =
                                        notification.kind === "request"
                                          ? chat.contact?.message
                                          : chat.messages.find(
                                              (message) =>
                                                message.id ===
                                                notification.messageId,
                                            )?.text;
                                      return (
                                        <li
                                          key={notification.id}
                                          className="notification-row"
                                          data-read={
                                            notification.read || undefined
                                          }
                                        >
                                          <button
                                            type="button"
                                            className="notification-item"
                                            onClick={() => {
                                              openNotification(
                                                chat,
                                                notification,
                                              );
                                              close();
                                            }}
                                          >
                                            <Icon
                                              size={18}
                                              aria-hidden="true"
                                              fill={
                                                notification.kind === "reaction"
                                                  ? "currentColor"
                                                  : "none"
                                              }
                                            />
                                            <span className="notification-item-copy">
                                              <strong>
                                                {notification.label}
                                              </strong>
                                              {messageText && (
                                                <span className="notification-message-preview">
                                                  <MessageText
                                                    text={messageText}
                                                    people={
                                                      chat.kind === "room"
                                                        ? (roomMembers[
                                                            chat.id
                                                          ] ??
                                                          roomMembers.lounge)
                                                        : undefined
                                                    }
                                                  />
                                                </span>
                                              )}
                                              <span className="notification-time">
                                                {notification.read
                                                  ? "Read"
                                                  : "Unread"}{" "}
                                                · {notification.when}
                                              </span>
                                            </span>
                                          </button>
                                          <button
                                            type="button"
                                            className="notification-dismiss"
                                            aria-label={`Dismiss ${notification.label} from ${chat.name}, ${notification.when}`}
                                            onClick={() =>
                                              dismissNotification(
                                                chat.id,
                                                notification.id,
                                              )
                                            }
                                          >
                                            <X size={16} aria-hidden="true" />
                                          </button>
                                        </li>
                                      );
                                    })}
                                  </ul>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </>
                  )}
                </PopoverPanel>
              </Popover>
              <Menu>
                <MenuButton
                  className="header-control header-profile"
                  aria-label="Profile"
                >
                  {(guestName ?? accountDisplayName).slice(0, 1).toUpperCase()}
                </MenuButton>
                <MenuItems
                  as={ScrollArea}
                  anchor="bottom end"
                  className="dropdown-panel message-menu profile-menu"
                >
                  <MenuItem>
                    <button
                      type="button"
                      onClick={() =>
                        guestName
                          ? setSignInOpen("options")
                          : setProfileId("n7q2f6d4")
                      }
                    >
                      {guestName ? (
                        <LogIn size={18} aria-hidden="true" />
                      ) : (
                        <UserRound size={18} aria-hidden="true" />
                      )}
                      {guestName ? "Claim account" : "Your profile"}
                    </button>
                  </MenuItem>
                  <MenuItem>
                    <button type="button">
                      <Settings size={18} aria-hidden="true" />
                      Settings
                    </button>
                  </MenuItem>
                  <MenuItem>
                    <button
                      type="button"
                      onClick={() => {
                        setSignedIn(false);
                        setGuestName(null);
                        setPendingRoom(null);
                        setSidebarCollapsed(false);
                        setProfileId(null);
                        openRooms();
                      }}
                    >
                      <LogOut size={18} aria-hidden="true" />
                      Log out
                    </button>
                  </MenuItem>
                </MenuItems>
              </Menu>
            </>
          ) : (
            <>
              <button
                type="button"
                className="header-control header-auth-button header-sign-up"
                onClick={() => setSignInOpen("signup")}
              >
                <UserRoundPlus size={20} aria-hidden="true" />
                Sign up
              </button>
              <button
                type="button"
                className="header-control header-auth-button"
                onClick={() => setSignInOpen("options")}
              >
                <LogIn size={20} aria-hidden="true" />
                Sign in
              </button>
            </>
          )}
        </div>
      </header>
      <main
        className={`app ${!signedIn ? "logged-out show-chat" : mobileChat ? "show-chat" : ""} ${sidebarCollapsed ? "sidebar-collapsed" : ""} ${!showRooms && selected.kind === "room" && membersOpen ? "show-room-members" : ""}`}
      >
        {signedIn && (
          <aside
            id="chat-sidebar"
            className="sidebar"
            aria-label="Chats"
            aria-hidden={sidebarHidden}
            inert={sidebarHidden}
          >
            <div className="sidebar-heading">
              <h1>Chats</h1>
              <button
                type="button"
                className={`browse-rooms-button ${showRooms && !legalPage ? "active" : ""}`}
                aria-current={showRooms && !legalPage ? "page" : undefined}
                onClick={openRooms}
              >
                <Compass size={16} aria-hidden="true" />
                Rooms
              </button>
            </div>
            <SidebarContent
              controls={
                <>
                  <label className="search">
                    <Search size={18} aria-hidden="true" />
                    <span className="sr-only">Search chats</span>
                    <input
                      value={query}
                      onChange={(event) => setQuery(event.target.value)}
                      placeholder="Search chats"
                    />
                    {query && (
                      <button
                        type="button"
                        className="clear-search"
                        onClick={() => setQuery("")}
                        aria-label="Clear search"
                      >
                        <X size={15} />
                      </button>
                    )}
                  </label>
                  <nav
                    className="filters"
                    role="toolbar"
                    aria-label="Filter chats"
                    onKeyDown={onFilterKey}
                    onBlur={(event) => {
                      if (!event.currentTarget.contains(event.relatedTarget)) {
                        setFocusedFilter(null);
                      }
                    }}
                  >
                    {filters.map((item) => (
                      <button
                        type="button"
                        key={item}
                        className={filter === item ? "active" : ""}
                        aria-pressed={filter === item}
                        tabIndex={item === (focusedFilter ?? filter) ? 0 : -1}
                        onFocus={() => setFocusedFilter(item)}
                        onClick={() => setFilter(item)}
                      >
                        {item}
                      </button>
                    ))}
                  </nav>
                </>
              }
            >
              <div
                ref={chatListRef}
                role="group"
                aria-label="Chat list"
                onFocus={(event) => {
                  if (!(event.target instanceof HTMLElement)) return;
                  const id =
                    event.target.closest<HTMLElement>(".chat-list-item")
                      ?.dataset.chatId;
                  if (id) setFocusedChatId(id);
                }}
                onBlur={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget)) {
                    setFocusedChatId(null);
                  }
                }}
                onKeyDownCapture={onListKey}
              >
                {visibleChats.map((chat, index) => (
                  <Fragment key={chat.id}>
                    {filter === "All" &&
                      (index === 0 ||
                        chatSection(visibleChats[index - 1]) !==
                          chatSection(chat)) && (
                        <h2 className="chat-section-heading">
                          {chatSection(chat)}
                        </h2>
                      )}
                    <div className="chat-list-item" data-chat-id={chat.id}>
                      <button
                        type="button"
                        className={`chat-row ${!showRooms && selectedId === chat.id ? "selected" : ""} ${(chat.kind === "person" && (chat.unreadCount ?? 0) > 0 && !notificationsOff(chat.id)) || hasUnreadRoomNotification(chat) ? "unread" : ""}`}
                        tabIndex={chat.id === chatStopId ? 0 : -1}
                        onClick={() => {
                          const room = favoriteUnjoinedRooms.some(
                            (item) => item.id === chat.id,
                          )
                            ? discoverRooms.find((item) => item.id === chat.id)
                            : undefined;
                          if (room) openRoom(room);
                          else openChat(chat.id);
                        }}
                      >
                        {!showRooms && selectedId === chat.id && (
                          <span className="sr-only desktop-current">
                            Current chat
                          </span>
                        )}
                        {chat.kind === "person" && (
                          <span className="sr-only">{chat.status}</span>
                        )}
                        {chat.kind === "person" &&
                          (chat.unreadCount ?? 0) > 0 && (
                            <span className="sr-only">Unread</span>
                          )}
                        {hasUnreadRoomNotification(chat) && (
                          <span className="sr-only">Unread notification</span>
                        )}
                        <Avatar chat={chat} />
                        <span className="row-copy">
                          <span className="row-top">
                            <span className="row-name">
                              <strong>
                                {chat.kind === "person"
                                  ? personLabelAmong(chat, visibleChatPeople)
                                  : chat.name}
                              </strong>
                            </span>
                            {chat.kind === "person" &&
                              chat.activityAt !== undefined && (
                                <span className="row-time">
                                  {relativeTime(chat.activityAt, now)}
                                </span>
                              )}
                          </span>
                          <span className="row-bottom">
                            <span>
                              {chat.kind === "room" && (
                                <>{roomForChat(chat.id).people} here · </>
                              )}
                              {chat.kind === "room"
                                ? chat.activityAt !== undefined
                                  ? `You wrote ${relativeTime(chat.activityAt, now)}`
                                  : favoriteUnjoinedRooms.some(
                                        (room) => room.id === chat.id,
                                      )
                                    ? "Not visited yet"
                                    : "Visited"
                                : chat.preview}
                            </span>
                            <span className="row-badges">
                              {(chat.kind === "person"
                                ? favorites.includes(chat.id)
                                : favoriteRooms.includes(chat.id)) && (
                                <FavoriteTag />
                              )}
                              {notificationsOff(chat.id) && <MutedTag />}
                              {chat.kind === "person" && (
                                <SafetyTags
                                  blocked={
                                    blockedPeople.includes(chat.id) ||
                                    reportedPeople.includes(chat.id)
                                  }
                                  reported={reportedPeople.includes(chat.id)}
                                />
                              )}
                            </span>
                          </span>
                        </span>
                      </button>
                      {chat.kind === "person" ? (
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
                        <ActionMenu
                          name={chat.name}
                          content={
                            <MoreHorizontal size={20} aria-hidden="true" />
                          }
                          listButton
                          tabIndex={-1}
                        >
                          <MenuItem>
                            <button
                              type="button"
                              onClick={(event) => {
                                if (
                                  event.detail === 0 &&
                                  (filter === "Favorites" ||
                                    filter === "All") &&
                                  favoriteRooms.includes(chat.id)
                                ) {
                                  restoreChatFocusAfterRemoval(chat.id);
                                }
                                toggleFavoriteRoom(chat.id);
                              }}
                            >
                              <Star
                                size={18}
                                aria-hidden="true"
                                fill={
                                  favoriteRooms.includes(chat.id)
                                    ? "currentColor"
                                    : "none"
                                }
                              />
                              {favoriteRooms.includes(chat.id)
                                ? "Remove favorite"
                                : "Add favorite"}
                            </button>
                          </MenuItem>
                          {!favoriteUnjoinedRooms.some(
                            (room) => room.id === chat.id,
                          ) && (
                            <>
                              {notificationAction(chat.id)}
                              {removeChatAction(chat.id)}
                            </>
                          )}
                        </ActionMenu>
                      )}
                    </div>
                  </Fragment>
                ))}
                {visibleChats.length === 0 && (
                  <p className="empty-list">
                    {query.trim()
                      ? "No chats found."
                      : filter === "Favorites"
                        ? "No favorites yet."
                        : filter === "Blocked & reported"
                          ? "No blocked or reported people."
                          : "No chats found."}
                  </p>
                )}
              </div>
            </SidebarContent>
          </aside>
        )}

        <div className="center-column">
          <div className="conversation-layout">
            {legalPage ? (
              <section
                className="conversation legal-page"
                aria-label={legalText[legalPage].title}
              >
                <ScrollArea key={legalPage} className="rooms-overview-scroll">
                  <div className="legal-page-content">
                    <article>
                      <h1>{legalText[legalPage].title}</h1>
                      <p className="legal-version">{legalText.updated}</p>
                      {legalText[legalPage].sections.map((section, index) => (
                        <section key={section.heading}>
                          <h2>
                            {index + 1}. {section.heading}
                          </h2>
                          {section.paragraphs?.map((text) => (
                            <p key={text}>
                              {withContact(text, "support@example.com").map(
                                (piece, i) =>
                                  "contact" in piece ? (
                                    <a
                                      key={i}
                                      href="mailto:support@example.com"
                                    >
                                      {piece.contact}
                                    </a>
                                  ) : (
                                    piece.text
                                  ),
                              )}
                            </p>
                          ))}
                          {section.items && (
                            <ul>
                              {section.items.map((item) => (
                                <li key={item}>{item}</li>
                              ))}
                            </ul>
                          )}
                        </section>
                      ))}
                    </article>
                  </div>
                </ScrollArea>
              </section>
            ) : showRooms ? (
              <section
                className="conversation rooms-overview"
                aria-label="Explore rooms"
              >
                <ScrollArea className="rooms-overview-scroll">
                  <div className="rooms-hero">
                    <div className="rooms-hero-content">
                      <div>
                        <h1>Good conversations start with a hello</h1>
                        <p>Pick a room to start chatting. No account needed</p>
                      </div>
                      <div className="rooms-hero-art" aria-hidden="true">
                        {roomSections.map(({ category, icon: Icon }) => {
                          return (
                            <span
                              key={category}
                              className="rooms-decor-icon"
                              data-room-theme={roomThemes[category]}
                            >
                              <Icon size={20} />
                            </span>
                          );
                        })}
                        <div className="rooms-hero-brand">
                          <MessagesSquare size={48} />
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="rooms-overview-content">
                    <div className="rooms-groups">
                      {roomSections.map(
                        ({ category, title, description, icon: Icon }) => {
                          const rooms = discoverRooms.filter(
                            (room) => room.category === category,
                          );
                          const roomGroups = [
                            rooms.filter((room) => !room.isRegion),
                            rooms.filter((room) => room.isRegion),
                          ];
                          return (
                            <section
                              className="rooms-section"
                              key={category}
                              aria-label={title}
                              data-room-theme={roomThemes[category]}
                            >
                              <div className="rooms-section-heading">
                                <h2>
                                  <Icon size={20} aria-hidden="true" />
                                  {title}
                                </h2>
                                <p>{description}</p>
                              </div>
                              {roomGroups.map(
                                (group, index) =>
                                  group.length > 0 && (
                                    <Fragment key={index}>
                                      {index === 1 && (
                                        <hr className="rooms-list-divider" />
                                      )}
                                      <div className="rooms-list">
                                        {group.map((room) => {
                                          const joined = chats.some(
                                            (chat) => chat.id === room.id,
                                          );
                                          return (
                                            <button
                                              type="button"
                                              className="room-list-row"
                                              key={room.id}
                                              onClick={() => openRoom(room)}
                                              title={room.description}
                                            >
                                              <Hash
                                                size={17}
                                                aria-hidden="true"
                                              />
                                              <span className="room-list-name">
                                                <span aria-hidden="true">
                                                  {roomListName(room, title)}
                                                </span>
                                                <span className="sr-only">
                                                  {roomFullName(room)}
                                                </span>
                                                {favoriteRooms.includes(
                                                  room.id,
                                                ) && <FavoriteTag />}
                                              </span>
                                              <span
                                                className="room-list-people"
                                                aria-hidden="true"
                                              >
                                                <span
                                                  className="room-online-dot"
                                                  aria-hidden="true"
                                                />
                                                {room.people}
                                              </span>
                                              <span className="sr-only">
                                                {room.people} here,{" "}
                                                {joined
                                                  ? "open room"
                                                  : "join room"}
                                              </span>
                                              <ArrowRight
                                                size={15}
                                                aria-hidden="true"
                                              />
                                            </button>
                                          );
                                        })}
                                      </div>
                                    </Fragment>
                                  ),
                              )}
                            </section>
                          );
                        },
                      )}
                    </div>
                  </div>
                </ScrollArea>
              </section>
            ) : (
              <section
                ref={conversationRef}
                className="conversation"
                aria-label={`Conversation with ${selectedLabel}`}
              >
                <header
                  className={`conversation-header ${showMessageSearch ? "searching" : ""}`}
                  data-room-theme={chatRoomTheme(selected)}
                >
                  <button
                    type="button"
                    className={`icon-button back-button ${selected.kind === "person" && returnToRoom?.personId === selected.id ? "room-back-button" : ""}`}
                    onClick={() => {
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
                      navigatePrototype("/chats");
                      setMobileChat(false);
                      setSidebarCollapsed(false);
                      setShowMessageSearch(false);
                      setMessageQuery("");
                      setMembersOpen(false);
                    }}
                    aria-label={
                      selected.kind === "person" &&
                      returnToRoom?.personId === selected.id
                        ? "Back to room"
                        : "Back to chats"
                    }
                  >
                    <ArrowLeft size={22} />
                  </button>
                  {selected.kind === "person" ? (
                    personActions(selected.id, <Avatar chat={selected} small />)
                  ) : (
                    <Avatar chat={selected} small />
                  )}
                  <div className="header-name">
                    <h2
                      className={
                        selected.kind === "room"
                          ? "room-header-category"
                          : undefined
                      }
                    >
                      {selected.kind === "room"
                        ? selectedRoomCategory
                        : selectedLabel}
                    </h2>
                    <p className="chat-status">
                      {selected.kind === "room" && (
                        <span className="room-header-title">
                          {selectedRoomTitle}
                        </span>
                      )}
                      {(selected.kind === "person"
                        ? favorites.includes(selected.id)
                        : favoriteRooms.includes(selected.id)) && (
                        <FavoriteTag />
                      )}
                      <span
                        role="img"
                        aria-label={
                          notificationsOff(selected.id)
                            ? "Notifications off"
                            : "Notifications on"
                        }
                        title={
                          notificationsOff(selected.id)
                            ? "Notifications off"
                            : "Notifications on"
                        }
                      >
                        {notificationsOff(selected.id) ? (
                          <BellOff size={14} aria-hidden="true" />
                        ) : (
                          <Bell size={14} aria-hidden="true" />
                        )}
                      </span>
                      {selected.kind === "person" && (
                        <>
                          <SafetyTags
                            blocked={chatBlocked || chatReported}
                            reported={chatReported}
                          />
                          <span
                            className="chat-status-separator"
                            aria-hidden="true"
                          />
                          <span>{selected.status}</span>
                        </>
                      )}
                    </p>
                  </div>
                  {showMessageSearch ? (
                    <div
                      className="message-search"
                      onPointerDown={(event) => {
                        if (
                          event.target instanceof Element &&
                          !event.target.closest("input, button")
                        ) {
                          event.preventDefault();
                        }
                      }}
                      onBlur={(event) => {
                        if (
                          !messageQuery.trim() &&
                          !event.currentTarget.contains(event.relatedTarget)
                        ) {
                          setShowMessageSearch(false);
                          setMessageQuery("");
                        }
                      }}
                    >
                      <Search size={18} aria-hidden="true" />
                      <label className="sr-only" htmlFor="message-search">
                        Search in {selectedLabel}
                      </label>
                      <input
                        id="message-search"
                        ref={messageSearchRef}
                        value={messageQuery}
                        onChange={(event) =>
                          setMessageQuery(event.target.value)
                        }
                        onKeyDown={(event) => {
                          if (event.key === "Escape") closeMessageSearch();
                        }}
                        placeholder="Search in chat"
                        autoComplete="off"
                      />
                      <button
                        type="button"
                        className="clear-search"
                        onClick={closeMessageSearch}
                        aria-label="Close message search"
                      >
                        <X size={18} />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      ref={messageSearchButtonRef}
                      className="icon-button"
                      onClick={() => setShowMessageSearch(true)}
                      aria-label="Search in chat"
                      aria-expanded={false}
                    >
                      <Search size={21} />
                    </button>
                  )}
                  {selected.kind === "person" ? (
                    personActions(
                      selected.id,
                      <MoreHorizontal size={21} aria-hidden="true" />,
                      {
                        chatId: selected.id,
                        buttonClassName: "icon-button",
                        alignEnd: true,
                      },
                    )
                  ) : (
                    <ActionMenu
                      name={selected.name}
                      content={<MoreHorizontal size={21} aria-hidden="true" />}
                      buttonClassName="icon-button"
                      alignEnd
                    >
                      <MenuItem>
                        <button
                          type="button"
                          onClick={() => toggleFavoriteRoom(selected.id)}
                        >
                          <Star
                            size={18}
                            aria-hidden="true"
                            fill={
                              favoriteRooms.includes(selected.id)
                                ? "currentColor"
                                : "none"
                            }
                          />
                          {favoriteRooms.includes(selected.id)
                            ? "Remove favorite"
                            : "Add favorite"}
                        </button>
                      </MenuItem>
                      {notificationAction(selected.id)}
                    </ActionMenu>
                  )}
                </header>
                <ScrollArea
                  className="messages"
                  viewportRef={messagesRef}
                  role="log"
                  aria-label={`Messages in ${selectedLabel}`}
                  aria-live="polite"
                  onFocus={messageNavigation.onFocus}
                  onBlur={messageNavigation.onBlur}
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
                        event.target.closest<HTMLElement>("[data-message]");
                      const stop =
                        message?.querySelector<HTMLElement>("[data-nav-id]");
                      if (stop && event.target !== stop) stop.focus();
                      return;
                    }
                    if (!event.shiftKey)
                      messageNavigation.onKeyDownCapture(event);
                  }}
                >
                  {normalizedMessageQuery ? (
                    <p className="search-results">
                      {visibleMessages.length === 0
                        ? "No messages found."
                        : `${visibleMessages.length} ${visibleMessages.length === 1 ? "message" : "messages"} found`}
                    </p>
                  ) : (
                    <div className="conversation-intro">
                      {selected.kind === "person" ? (
                        personActions(selected.id, <Avatar chat={selected} />, {
                          tabIndex: -1,
                        })
                      ) : (
                        <Avatar chat={selected} />
                      )}
                      <h3>{selectedLabel}</h3>
                      {selected.kind === "room" ? (
                        <p>A place for good conversations</p>
                      ) : (
                        <p className="intro-detail">
                          {selected.contact
                            ? `${selected.contact.initiator === "you" ? "You" : selectedLabel} requested contact · ${selected.contact.when}`
                            : chatReadOnly || declinedRequest
                              ? "You haven't exchanged messages."
                              : needsIntroduction
                                ? "Send a message request. You can chat after they accept."
                                : `Say hello to ${selected.name.split(" ")[0]}.`}
                        </p>
                      )}
                      {selected.kind === "person" && selected.contact && (
                        <blockquote
                          className="intro-request"
                          data-message-id="contact-request"
                        >
                          {selected.contact.message}
                        </blockquote>
                      )}
                    </div>
                  )}
                  {!normalizedMessageQuery && selected.kind === "room" && (
                    <div className="history-controls">
                      <p>Rooms keep the latest 500 messages.</p>
                      {historyStart > 0 ? (
                        <button
                          type="button"
                          onClick={() => loadHistory("older")}
                        >
                          Load {Math.min(50, historyStart)} older messages
                        </button>
                      ) : (
                        <p>
                          You've reached the beginning of available history.
                        </p>
                      )}
                    </div>
                  )}
                  {!normalizedMessageQuery &&
                    events.map((event, index) =>
                      event.afterMessage === 0 ? (
                        <ConversationEvent
                          key={index}
                          event={event}
                          name={selectedLabel}
                        />
                      ) : null,
                    )}
                  {visibleMessages.map((message, index) => {
                    const previous = visibleMessages[index - 1];
                    const next = visibleMessages[index + 1];
                    const originalIndex = selected.messages.indexOf(message);
                    const messageId = message.id;
                    const messageKey = messageKeys[index];
                    const messageReactions = reactions[messageKey] ?? [];
                    const personId =
                      selected.kind === "person"
                        ? selected.id
                        : (message.authorId ?? "");
                    const personName = personId
                      ? roomPeople
                        ? personLabelAmong(personById(personId), roomPeople)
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
                          (event) => event.afterMessage === originalIndex + 1,
                        ));
                    return (
                      <Fragment key={messageKey}>
                        <div
                          className={`message-group ${continues ? "continuation" : ""} ${followedBySame ? "has-next" : ""}`}
                          data-message
                          data-message-id={message.id}
                          data-notification-target={
                            chatWindow?.targetId === message.id &&
                            message.id !== undefined
                              ? true
                              : undefined
                          }
                          onKeyDown={onPrototypeMessageKey}
                        >
                          {message.time && (
                            <div className="timestamp">{message.time}</div>
                          )}
                          <div
                            className={`message-line ${message.own ? "own" : ""}`}
                          >
                            {!message.own &&
                              (followedBySame ? (
                                <span
                                  className="message-avatar avatar-placeholder"
                                  aria-hidden="true"
                                />
                              ) : (
                                personActions(
                                  personId,
                                  <span
                                    className={`message-avatar ${selected.kind === "person" ? selected.color : ""}`}
                                    aria-hidden="true"
                                  >
                                    <img
                                      src={personAvatar(
                                        message.author,
                                        personId,
                                      )}
                                      alt=""
                                    />
                                  </span>,
                                  {
                                    sourceRoom:
                                      selected.kind === "room"
                                        ? selected.name
                                        : undefined,
                                    tabIndex: -1,
                                    name: personName,
                                  },
                                )
                              ))}
                            <div className="message-content">
                              {!message.own &&
                                selected.kind === "room" &&
                                !continues && (
                                  <span className="sender-name">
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
                                    {notificationsOff(personId) && <MutedTag />}
                                    <SafetyTags
                                      blocked={senderBlocked}
                                      reported={reported}
                                    />
                                  </span>
                                )}
                              <div
                                className="message-interaction"
                                onPointerEnter={fitMessageActions}
                                onFocus={fitMessageActions}
                              >
                                {selected.kind === "room" && !message.own ? (
                                  <button
                                    type="button"
                                    className="bubble room-message"
                                    data-nav-id={messageKey}
                                    tabIndex={
                                      messageNavigation.stopId === messageKey
                                        ? 0
                                        : -1
                                    }
                                    aria-label={`Open private chat with ${personName}: ${message.replyTo ? `Replying to ${replyAuthorLabel(message.replyTo, roomPeople)}: ${message.replyTo.text}. ` : ""}${message.text}`}
                                    aria-describedby={`sent-at-${messageKey}`}
                                    onClick={() => openPersonChat(personId)}
                                  >
                                    {message.replyTo && (
                                      <ReplyQuote
                                        reply={message.replyTo}
                                        people={roomPeople}
                                      />
                                    )}
                                    <MessageText
                                      text={message.text}
                                      people={roomPeople}
                                    />
                                  </button>
                                ) : (
                                  <div
                                    className="bubble"
                                    data-nav-id={messageKey}
                                    tabIndex={
                                      messageNavigation.stopId === messageKey
                                        ? 0
                                        : -1
                                    }
                                    aria-describedby={`sent-at-${messageKey}`}
                                    onClick={(event) =>
                                      event.currentTarget.focus()
                                    }
                                  >
                                    {message.replyTo && (
                                      <ReplyQuote
                                        reply={message.replyTo}
                                        people={roomPeople}
                                      />
                                    )}
                                    <MessageText
                                      text={message.text}
                                      people={roomPeople}
                                    />
                                  </div>
                                )}
                                <div
                                  className={`message-actions ${(chatReadOnly || senderBlocked) && !message.own ? "read-only-actions" : ""}`}
                                >
                                  <span
                                    className="message-action-time"
                                    id={`sent-at-${messageKey}`}
                                  >
                                    {message.sentAt}
                                  </span>
                                  {!message.own && (
                                    <div
                                      className="message-action-controls"
                                      data-bar
                                      role="group"
                                      aria-label={
                                        chatReadOnly || senderBlocked
                                          ? "Message actions"
                                          : "Message reactions and actions"
                                      }
                                    >
                                      {!chatReadOnly && !senderBlocked && (
                                        <>
                                          {["👍", "❤️", "😆", "😮"].map(
                                            (emoji) => (
                                              <button
                                                key={emoji}
                                                type="button"
                                                tabIndex={-1}
                                                aria-label={`React with ${emoji}`}
                                                aria-pressed={messageReactions.includes(
                                                  emoji,
                                                )}
                                                onClick={() =>
                                                  toggleReaction(
                                                    messageKey,
                                                    emoji,
                                                  )
                                                }
                                              >
                                                {emoji}
                                              </button>
                                            ),
                                          )}
                                          <Popover>
                                            <PopoverButton
                                              aria-label="Choose another reaction"
                                              tabIndex={-1}
                                            >
                                              <SmilePlus
                                                size={18}
                                                aria-hidden="true"
                                              />
                                            </PopoverButton>
                                            <PopoverPanel
                                              anchor="top start"
                                              className="dropdown-panel reaction-picker"
                                              role="dialog"
                                              aria-label="Choose a reaction"
                                            >
                                              {({ close }) => (
                                                <>
                                                  {emojiOptions.map(
                                                    ([emoji, name]) => (
                                                      <button
                                                        key={name}
                                                        type="button"
                                                        aria-label={`React with ${name}`}
                                                        aria-pressed={messageReactions.includes(
                                                          emoji,
                                                        )}
                                                        onClick={() => {
                                                          toggleReaction(
                                                            messageKey,
                                                            emoji,
                                                          );
                                                          close();
                                                        }}
                                                      >
                                                        {emoji}
                                                      </button>
                                                    ),
                                                  )}
                                                </>
                                              )}
                                            </PopoverPanel>
                                          </Popover>
                                          {!pendingRequest &&
                                            !declinedRequest &&
                                            messageId && (
                                              <button
                                                type="button"
                                                tabIndex={-1}
                                                aria-label="Reply to message"
                                                title="Reply to message"
                                                onClick={() => {
                                                  setReplyDrafts((current) => ({
                                                    ...current,
                                                    [selectedId]: {
                                                      messageId,
                                                      author: personName,
                                                      avatarName:
                                                        message.author,
                                                      authorId:
                                                        personId || undefined,
                                                      text: message.text,
                                                    },
                                                  }));
                                                  composerRef.current?.focus();
                                                }}
                                              >
                                                <Reply
                                                  size={18}
                                                  aria-hidden="true"
                                                />
                                              </button>
                                            )}
                                        </>
                                      )}
                                      <button
                                        type="button"
                                        tabIndex={-1}
                                        aria-label="Report message"
                                        title="Report message"
                                        onClick={() =>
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
                                      >
                                        <Flag size={18} aria-hidden="true" />
                                      </button>
                                    </div>
                                  )}
                                </div>
                              </div>
                              {(message.receivedReactions?.length ||
                                (!message.own &&
                                  messageReactions.length > 0)) && (
                                <div
                                  className="message-reactions"
                                  role="group"
                                  aria-label={
                                    message.receivedReactions?.length
                                      ? "Reactions"
                                      : "Your reactions"
                                  }
                                >
                                  {message.receivedReactions?.map(
                                    (reaction) => (
                                      <span
                                        key={`${reaction.author}:${reaction.emoji}`}
                                        className="received-reaction"
                                        role="img"
                                        aria-label={`${reaction.author} reacted ${reaction.emoji}`}
                                        title={`${reaction.author} reacted ${reaction.emoji}`}
                                      >
                                        {reaction.emoji}
                                      </span>
                                    ),
                                  )}
                                  {!message.own &&
                                    messageReactions.map((emoji) => (
                                      <button
                                        key={emoji}
                                        type="button"
                                        data-chip
                                        tabIndex={-1}
                                        disabled={chatReadOnly || senderBlocked}
                                        aria-label={
                                          chatReadOnly || senderBlocked
                                            ? `${emoji} reaction`
                                            : `Remove ${emoji} reaction`
                                        }
                                        onClick={() =>
                                          toggleReaction(messageKey, emoji)
                                        }
                                      >
                                        {emoji}
                                      </button>
                                    ))}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                        {!normalizedMessageQuery &&
                          events.map((event, eventIndex) =>
                            event.afterMessage === originalIndex + 1 ? (
                              <ConversationEvent
                                key={eventIndex}
                                event={event}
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
                      <div className="history-controls">
                        <button
                          type="button"
                          onClick={() => loadHistory("newer")}
                        >
                          Load{" "}
                          {Math.min(50, selected.messages.length - historyEnd)}{" "}
                          newer messages
                        </button>
                      </div>
                    )}
                </ScrollArea>
                {!normalizedMessageQuery &&
                  selected.kind === "room" &&
                  historyEnd < selected.messages.length && (
                    <div className="history-jump">
                      <span>Viewing older messages</span>
                      <button
                        type="button"
                        onClick={() => setMessageWindow(null)}
                      >
                        Jump to latest
                      </button>
                    </div>
                  )}
                {chatReadOnly ? (
                  <div className="read-only-notice" role="status">
                    {(chatReported || chatBlocked) && (
                      <div>
                        <p>
                          {chatReported
                            ? `You reported and blocked ${selectedLabel}.`
                            : `You blocked ${selectedLabel}.`}
                        </p>
                        <button
                          type="button"
                          className="contact-status-action"
                          onClick={() =>
                            chatReported
                              ? setReportId(selected.id)
                              : changeBlocked(selected.id, false)
                          }
                        >
                          {chatReported ? "View report" : "Unblock"}
                        </button>
                      </div>
                    )}
                    {blockedByPerson && (
                      <p>
                        {selectedLabel} blocked you. Only they can unblock you.
                      </p>
                    )}
                    <p>Messages and reactions are unavailable.</p>
                  </div>
                ) : pendingRequest ? (
                  <div className="request-notice" role="status">
                    {selected.contact?.initiator === "them" ? (
                      <>
                        <p>Accept this request to start chatting.</p>
                        <div className="request-actions">
                          <button
                            type="button"
                            onClick={() => respondToRequest(true)}
                          >
                            Accept
                          </button>
                          <button
                            type="button"
                            onClick={() => respondToRequest(false)}
                          >
                            Decline
                          </button>
                        </div>
                      </>
                    ) : (
                      <p>
                        Request sent. Awaiting a response from {selectedLabel}.
                      </p>
                    )}
                  </div>
                ) : declinedRequest ? (
                  <div className="request-notice" role="status">
                    <p>You declined this request.</p>
                    <div className="request-actions">
                      <button
                        type="button"
                        onClick={() => respondToRequest(true)}
                      >
                        Allow messages
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    {replyDrafts[selectedId] && (
                      <div className="reply-composer">
                        <ReplyQuote
                          reply={replyDrafts[selectedId]}
                          people={roomPeople}
                        />
                        <button
                          type="button"
                          aria-label="Cancel reply"
                          onClick={() => {
                            setReplyDrafts((current) => ({
                              ...current,
                              [selectedId]: undefined,
                            }));
                            composerRef.current?.focus();
                          }}
                        >
                          <X size={18} aria-hidden="true" />
                        </button>
                      </div>
                    )}
                    <form className="composer" onSubmit={sendMessage}>
                      <AttachmentPicker
                        key={selectedId}
                        onEmoji={insertEmoji}
                      />
                      <label
                        id="message-label"
                        className="sr-only"
                        htmlFor="message"
                      >
                        Message {selectedLabel}
                      </label>
                      <PrototypeMessageInput
                        key={`message-${selectedId}`}
                        ref={composerRef}
                        value={drafts[selectedId] ?? ""}
                        onChange={(value) =>
                          setDrafts((current) => ({
                            ...current,
                            [selectedId]: value,
                          }))
                        }
                        placeholder={
                          needsIntroduction
                            ? "Say hello or mention a shared interest..."
                            : "Write a message..."
                        }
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
                      />
                      <button
                        type="submit"
                        className="send-button"
                        disabled={!(drafts[selectedId] ?? "").trim()}
                        aria-label={
                          needsIntroduction
                            ? "Send message request"
                            : "Send message"
                        }
                      >
                        <Send size={20} />
                      </button>
                    </form>
                  </>
                )}
              </section>
            )}
            {!showRooms && selected.kind === "room" && (
              <div className="room-sidebar-frame">
                <aside
                  id="room-members-sidebar"
                  className="sidebar room-sidebar"
                  aria-label="Room members"
                  aria-hidden={!membersOpen}
                  inert={!membersOpen}
                >
                  <div
                    className="sidebar-heading"
                    data-room-theme={chatRoomTheme(selected)}
                  >
                    <h2>People</h2>
                    {membersOpen && (
                      <Popover className="member-filter-control">
                        <PopoverButton className="member-filter-button">
                          <SlidersHorizontal size={16} aria-hidden="true" />
                          Filters
                          {(selectedMemberCategories.length !==
                            allMemberCategories.length ||
                            ageRange[0] !== 18 ||
                            ageRange[1] !== 78) && (
                            <span className="filter-active">
                              <span className="sr-only"> active</span>
                            </span>
                          )}
                        </PopoverButton>
                        <PopoverPanel
                          anchor="bottom end"
                          className="dropdown-panel member-filter-panel"
                        >
                          <div className="member-filters">
                            <fieldset className="member-categories">
                              <legend>Show people</legend>
                              <div
                                ref={memberCategoryKeys.ref}
                                className="member-category-choices"
                                role="toolbar"
                                aria-label="Show people"
                                onFocus={memberCategoryKeys.onFocus}
                                onKeyDown={(event) => {
                                  if (
                                    !event.altKey &&
                                    !event.ctrlKey &&
                                    !event.metaKey &&
                                    !event.shiftKey
                                  ) {
                                    memberCategoryKeys.onKeyDown(event);
                                  }
                                }}
                              >
                                <label>
                                  <input
                                    type="checkbox"
                                    data-grid-item
                                    checked={
                                      selectedMemberCategories.length ===
                                      allMemberCategories.length
                                    }
                                    ref={(input) => {
                                      if (input) {
                                        input.indeterminate =
                                          selectedMemberCategories.length > 0 &&
                                          selectedMemberCategories.length <
                                            allMemberCategories.length;
                                      }
                                    }}
                                    onChange={(event) =>
                                      setSelectedMemberCategories(
                                        event.target.checked
                                          ? allMemberCategories
                                          : [],
                                      )
                                    }
                                  />
                                  <UsersRound size={16} aria-hidden="true" />
                                  All
                                </label>
                                {allMemberCategories.map((name) => {
                                  const Icon = memberCategoryIcons[name];
                                  return (
                                    <label key={name}>
                                      <input
                                        type="checkbox"
                                        data-grid-item
                                        checked={selectedMemberCategories.includes(
                                          name,
                                        )}
                                        onChange={(event) => {
                                          const checked = event.target.checked;
                                          setSelectedMemberCategories(
                                            (current) =>
                                              checked
                                                ? [...current, name]
                                                : current.filter(
                                                    (value) => value !== name,
                                                  ),
                                          );
                                        }}
                                      />
                                      <Icon
                                        className={
                                          name === "Moderators"
                                            ? "moderator-badge"
                                            : undefined
                                        }
                                        size={16}
                                        aria-hidden="true"
                                      />
                                      {name}
                                    </label>
                                  );
                                })}
                              </div>
                            </fieldset>
                            <AgeFilter
                              value={ageRange}
                              onChange={setAgeRange}
                            />
                          </div>
                        </PopoverPanel>
                      </Popover>
                    )}
                  </div>
                  <SidebarContent>
                    <div
                      ref={memberListRef}
                      role="group"
                      aria-label="Room member list"
                      onFocus={(event) => {
                        if (!(event.target instanceof HTMLElement)) return;
                        const id =
                          event.target.closest<HTMLElement>(".chat-list-item")
                            ?.dataset.memberId;
                        if (id) setFocusedMemberId(id);
                      }}
                      onBlur={(event) => {
                        if (
                          !event.currentTarget.contains(event.relatedTarget)
                        ) {
                          setFocusedMemberId(null);
                        }
                      }}
                      onKeyDownCapture={onListKey}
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
                          <div
                            className="chat-list-item"
                            key={member.id}
                            data-member-id={member.id}
                          >
                            <button
                              type="button"
                              className={`chat-row member-row ${member.moderator ? "moderator-row" : ""}`}
                              tabIndex={member.id === memberStopId ? 0 : -1}
                              onClick={(event) => {
                                focusChatAfterMemberOpen.current =
                                  event.detail === 0;
                                openPersonChat(member.id);
                              }}
                            >
                              <span className="sr-only">{status}</span>
                              <span
                                className={`avatar ${member.moderator ? "moderator-avatar" : member.color}`}
                                aria-hidden="true"
                              >
                                <img
                                  src={personAvatar(member.name, member.id)}
                                  alt=""
                                />
                                <span
                                  className={`status-dot ${statusColor(status)}`}
                                />
                              </span>
                              <span className="row-copy">
                                <span className="row-top">
                                  <span className="row-name">
                                    <strong>
                                      {personLabelAmong(member, visibleMembers)}
                                    </strong>
                                    {favorites.includes(member.id) && (
                                      <FavoriteTag />
                                    )}
                                    {notificationsOff(member.id) && (
                                      <MutedTag />
                                    )}
                                  </span>
                                </span>
                                <span className="row-bottom">
                                  <span className="member-category-label">
                                    <Icon size={15} aria-hidden="true" />
                                    {member.moderator
                                      ? "Moderator"
                                      : member.gender}{" "}
                                    · {member.age}
                                  </span>
                                </span>
                              </span>
                            </button>
                            {personActions(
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
                          </div>
                        );
                      })}
                      {visibleMembers.length === 0 && (
                        <p className="empty-list">
                          No people match these filters.
                        </p>
                      )}
                    </div>
                  </SidebarContent>
                </aside>
              </div>
            )}
            {!showRooms && selected.kind === "room" && (
              <button
                type="button"
                ref={membersToggleRef}
                className="icon-button members-toggle"
                onPointerDown={(event) => {
                  if (showMessageSearch && !messageQuery.trim()) {
                    event.preventDefault();
                  }
                }}
                onClick={(event) => {
                  if (showMessageSearch && !messageQuery.trim()) {
                    setShowMessageSearch(false);
                  }
                  if (
                    !membersOpen &&
                    window.matchMedia(
                      "(min-width: 701px) and (max-width: 950px)",
                    ).matches
                  ) {
                    setSidebarCollapsed(true);
                  }
                  navigatePrototype(roomPath(selected.id, !membersOpen));
                  setMembersOpen((open) => !open);
                  event.currentTarget.focus();
                }}
                aria-label={
                  membersOpen ? "Collapse room members" : "Expand room members"
                }
                aria-controls="room-members-sidebar"
                aria-expanded={membersOpen}
              >
                {membersOpen ? (
                  <>
                    <PanelRightClose
                      className="members-collapse-desktop"
                      size={21}
                      aria-hidden="true"
                    />
                    <X
                      className="members-close-mobile"
                      size={21}
                      aria-hidden="true"
                    />
                  </>
                ) : (
                  <UsersRound size={21} aria-hidden="true" />
                )}
              </button>
            )}
          </div>
        </div>
      </main>
      {signInOpen && (
        <PrototypeSignIn
          initialView={signInOpen}
          claimName={guestName}
          room={pendingRoom}
          onClose={() => {
            setSignInOpen(false);
            setPendingRoom(null);
          }}
          onSignIn={(name) => {
            setSignedIn(true);
            if (guestName && !name) setAccountDisplayName(guestName);
            else if (!name) setAccountDisplayName("Alex");
            setGuestName(name ?? null);
            setSidebarCollapsed(false);
            setSignInOpen(false);
            if (pendingRoom) enterRoom(pendingRoom);
            setPendingRoom(null);
          }}
          onLegal={(page) => {
            setSignInOpen(false);
            setPendingRoom(null);
            openLegalPage(page);
          }}
        />
      )}
      <Dialog
        open={profileId !== null}
        onClose={() => setProfileId(null)}
        className="profile-dialog"
      >
        <DialogBackdrop className="profile-backdrop" />
        <DialogScrollArea>
          <DialogPanel className="profile-panel person-profile">
            <CloseButton className="dialog-close" aria-label="Close">
              <X size={20} aria-hidden="true" />
            </CloseButton>
            <div className="profile-identity">
              {profileName && (
                <span className="profile-avatar">
                  <img
                    className="profile-picture"
                    src={personAvatar(profileName, profileId ?? undefined)}
                    alt=""
                  />
                  {profileStatus && (
                    <span
                      className={`status-dot ${statusColor(profileStatus)}`}
                      aria-hidden="true"
                    />
                  )}
                </span>
              )}
              <div className="profile-identity-text">
                <DialogTitle>
                  {profileId &&
                    personLabel(profileId, profileName ?? undefined)}
                </DialogTitle>
                {profileStatus && (
                  <p className="profile-status">{profileStatus}</p>
                )}
              </div>
            </div>
            {profile && (
              <div className="profile-details">
                <section>
                  <h3>About</h3>
                  <p>{profile.about}</p>
                </section>
                <dl className="profile-facts">
                  {profileAge !== undefined && (
                    <div>
                      <dt>Age</dt>
                      <dd>{profileAge}</dd>
                    </div>
                  )}
                  {profileGender && GenderIcon && (
                    <div>
                      <dt>Gender</dt>
                      <dd className="profile-fact-value">
                        <GenderIcon size={16} aria-hidden="true" />
                        {profileGender}
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt>Country</dt>
                    <dd className="profile-fact-value profile-country">
                      {CountryFlag && <CountryFlag aria-hidden="true" />}
                      {profile.country}
                    </dd>
                  </div>
                  <div>
                    <dt>Languages</dt>
                    <dd>{profile.languages.join(", ")}</dd>
                  </div>
                </dl>
                <section>
                  <h3>Open to</h3>
                  <ul className="profile-interests">
                    {profile.openTo.map((option) => (
                      <li key={option}>{option}</li>
                    ))}
                  </ul>
                </section>
                <section>
                  <h3>Interested in</h3>
                  <ul className="profile-interests">
                    {profile.interestedIn.map((option) => (
                      <li key={option}>{option}</li>
                    ))}
                  </ul>
                </section>
                <section>
                  <h3>Sexual interests</h3>
                  <ul className="profile-interests">
                    {profile.sexualInterests.map((interest) => (
                      <li key={interest}>{interest}</li>
                    ))}
                  </ul>
                </section>
                <section>
                  <h3>Hobbies</h3>
                  <ul className="profile-interests">
                    {profile.hobbies.map((hobby) => (
                      <li key={hobby}>{hobby}</li>
                    ))}
                  </ul>
                </section>
              </div>
            )}
          </DialogPanel>
        </DialogScrollArea>
      </Dialog>
      <Dialog
        open={reportId !== null}
        onClose={() => setReportId(null)}
        className="profile-dialog"
      >
        <DialogBackdrop className="profile-backdrop" />
        <DialogScrollArea>
          <DialogPanel className="profile-panel report-panel">
            <CloseButton className="dialog-close" aria-label="Close">
              <X size={20} aria-hidden="true" />
            </CloseButton>
            <DialogTitle>
              Report about {reportId && personLabel(reportId)}
            </DialogTitle>
            <p>
              {reportId && reports[reportId]?.length > 1
                ? `You submitted ${reports[reportId].length} reports.`
                : reportId && reports[reportId]?.[0]?.scope === "message"
                  ? "You reported a message."
                  : "You reported this person."}{" "}
              Withdrawing will also unblock them.
            </p>
            {reportId &&
              reports[reportId]?.map((report, index) => (
                <div key={index} className="report-detail">
                  {report.scope === "person" && (
                    <h3 className="report-detail-label">Reported person</h3>
                  )}
                  {report.sourceRoom && (
                    <>
                      <span className="report-detail-label">General chat</span>
                      <span>{report.sourceRoom}</span>
                    </>
                  )}
                  {report.messageText && (
                    <>
                      <h3 className="report-detail-label">Reported message</h3>
                      <blockquote className="report-quote">
                        {report.messageText}
                      </blockquote>
                    </>
                  )}
                </div>
              ))}
            <div className="report-buttons">
              <button
                type="button"
                onClick={() => {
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
              >
                {reportId && reports[reportId]?.length > 1
                  ? "Withdraw reports and unblock"
                  : "Withdraw and unblock"}
              </button>
            </div>
          </DialogPanel>
        </DialogScrollArea>
      </Dialog>
      <Dialog
        open={reportDraft !== null}
        onClose={() => setReportDraft(null)}
        className="profile-dialog"
      >
        <DialogBackdrop className="profile-backdrop" />
        <DialogScrollArea>
          <DialogPanel className="profile-panel report-panel">
            <CloseButton className="dialog-close" aria-label="Close">
              <X size={20} aria-hidden="true" />
            </CloseButton>
            <DialogTitle>
              {reportDraft?.scope === "message"
                ? "Report message"
                : "Report person"}
            </DialogTitle>
            <p>
              Reporting {reportDraft && personLabel(reportDraft.personId)} will
              also block them.
            </p>
            {reportDraft?.sourceRoom && (
              <div className="report-detail">
                <span className="report-detail-label">General chat</span>
                <span>{reportDraft.sourceRoom}</span>
              </div>
            )}
            {reportDraft?.messageText && (
              <div className="report-detail">
                <h3 className="report-detail-label">Message to report</h3>
                <blockquote className="report-quote">
                  {reportDraft.messageText}
                </blockquote>
              </div>
            )}
            <div className="report-buttons">
              <button
                type="button"
                onClick={(event) => {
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
              >
                Report and block
              </button>
            </div>
          </DialogPanel>
        </DialogScrollArea>
      </Dialog>
    </div>
  );
}

const root = createRoot(document.getElementById("root")!);
Promise.all([
  document.fonts.load('400 16px "Roboto Variable"'),
  document.fonts.load('400 40px "Bebas Neue"'),
])
  .catch((error: unknown) => {
    console.error("Unable to load prototype fonts.", error);
  })
  .then(() => {
    root.render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
  });
