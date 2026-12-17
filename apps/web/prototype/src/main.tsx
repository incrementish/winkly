import {
  Fragment,
  StrictMode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type HTMLAttributes,
  type ReactNode,
  type RefObject,
  type SyntheticEvent,
} from "react";
import { createRoot } from "react-dom/client";
import { Avatar as DiceBearAvatar, Style } from "@dicebear/core";
import lorelei from "@dicebear/styles/lorelei.json";
import { AU, CA, DK, ES, FR, GB, KR, NO } from "country-flag-icons/react/3x2";
import { OverlayScrollbars } from "overlayscrollbars";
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
  Ban,
  Bell,
  Flag,
  Hash,
  ImagePlus,
  Mars,
  MessagesSquare,
  MoreHorizontal,
  NonBinary,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  Plus,
  Search,
  Send,
  ShieldCheck,
  SmilePlus,
  Star,
  UserRound,
  UsersRound,
  Venus,
  X,
  type LucideIcon,
} from "lucide-react";
import "./style.css";

type Message = {
  author: string;
  text: string;
  own?: boolean;
  time?: string;
  sentAt: string;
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

type Chat = {
  id: string;
  name: string;
  kind: "room" | "person";
  initials: string;
  color: string;
  status: string;
  preview: string;
  time: string;
  unread?: boolean;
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
  name: string;
  gender: "Woman" | "Man" | "Non-binary" | "Other";
  age: number;
  color: string;
  own?: boolean;
  moderator?: boolean;
};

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
      name: "Alex Morgan",
      gender: "Non-binary",
      age: 29,
      color: "lavender",
      own: true,
    },
    { name: "Maya Jensen", gender: "Woman", age: 28, color: "peach" },
    { name: "Sam Rivera", gender: "Man", age: 34, color: "mint" },
    { name: "Avery Taylor", gender: "Other", age: 25, color: "blue" },
    {
      name: "Morgan Lee",
      gender: "Other",
      age: 41,
      color: "gold",
      moderator: true,
    },
  ],
  creative: [
    {
      name: "Alex Morgan",
      gender: "Non-binary",
      age: 29,
      color: "lavender",
      own: true,
    },
    { name: "Jules", gender: "Non-binary", age: 31, color: "mint" },
    { name: "Avery Taylor", gender: "Other", age: 25, color: "lavender" },
    { name: "Nora Hansen", gender: "Woman", age: 37, color: "peach" },
    {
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
  "Maya Jensen": {
    country: "Denmark",
    languages: ["Danish", "English"],
    hobbies: ["Coffee", "Walking", "Photography"],
    openTo: ["Chat", "Friendship", "Dating"],
    interestedIn: ["Men", "Women", "Non-binary people"],
    sexualInterests: ["Kissing", "Sensual touch", "Cuddling"],
    about: "Always up for a good conversation and a walk outdoors.",
  },
  "Sam Rivera": {
    country: "Spain",
    languages: ["Spanish", "English"],
    hobbies: ["Music", "Cooking", "Travel"],
    openTo: ["Chat", "Friendship", "One-night stand"],
    interestedIn: ["Women", "Trans people"],
    sexualInterests: ["Flirting", "Sensual touch", "Roleplay"],
    about: "Enjoys trying new recipes and making weekend plans.",
  },
  "Avery Taylor": {
    country: "Canada",
    languages: ["English", "French"],
    hobbies: ["Art", "Books", "Gaming"],
    openTo: ["Chat", "Friendship", "Relationship"],
    interestedIn: ["Everyone"],
    sexualInterests: ["Kissing", "Cuddling", "Roleplay"],
    about: "Curious about creative ideas and the people behind them.",
  },
  "Morgan Lee": {
    country: "United Kingdom",
    languages: ["English"],
    hobbies: ["Community", "Gardening", "Music"],
    openTo: ["Chat", "Friendship"],
    interestedIn: ["Everyone"],
    sexualInterests: ["Cuddling", "Sensual touch"],
    about: "Enjoys helping people feel welcome and sharing ideas.",
  },
  Jules: {
    country: "France",
    languages: ["French", "English"],
    hobbies: ["Design", "Art", "Film"],
    openTo: ["Chat", "Dating", "Casual encounters"],
    interestedIn: ["Women", "Non-binary people", "Trans people"],
    sexualInterests: ["Flirting", "Roleplay", "Bondage"],
    about: "Loves exploring new ideas and creative projects.",
  },
  "Nora Hansen": {
    country: "Norway",
    languages: ["Norwegian", "English"],
    hobbies: ["Crafts", "Nature", "Reading"],
    openTo: ["Chat", "Friendship", "Relationship"],
    interestedIn: ["Men", "Women"],
    sexualInterests: ["Kissing", "Cuddling", "Sensual touch"],
    about: "Usually working on a creative project or planning a hike.",
  },
  "Leo Park": {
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
  "Jamie Lee": {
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
    name: "The Lounge",
    kind: "room",
    initials: "TL",
    color: "lavender",
    status: "5 people here",
    preview: "Sam: Count me in!",
    time: "2 min",
    messages: [
      {
        author: "Maya",
        text: "Hey everyone! How is your day going?",
        time: "Today at 10:24",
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
        text: "Same here. Anyone doing anything fun this weekend?",
        sentAt: "Today at 10:26",
      },
      {
        author: "Maya",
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
        text: "Count me in! It's been too long since we all caught up.",
        sentAt: "Today at 10:33",
      },
    ],
  },
  {
    id: "maya",
    name: "Maya Jensen",
    kind: "person",
    initials: "MJ",
    color: "peach",
    status: "Active now",
    preview: "Looking forward to it!",
    time: "12 min",
    unread: true,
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
    id: "sam",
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
        sourceRoom: "The Lounge",
      },
    ],
  },
  {
    id: "creative",
    name: "Creative Corner",
    kind: "room",
    initials: "CC",
    color: "gold",
    status: "5 people here",
    preview: "Nora: I'd like to share mine too.",
    time: "3 h",
    messages: [
      {
        author: "Jules",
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
      { author: "Jules", text: "Love this idea", sentAt: "Today at 8:18" },
      {
        author: "Avery",
        text: "I'm looking forward to seeing everyone's ideas.",
        sentAt: "Today at 8:18",
      },
      {
        author: "Nora",
        text: "I'd like to share mine too.",
        sentAt: "Today at 8:19",
      },
    ],
  },
  {
    id: "leo",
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
    id: "nora",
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
        sourceRoom: "Creative Corner",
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
    id: "jamie",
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
    id: "jules",
    name: "Jules",
    kind: "person",
    initials: "JU",
    color: "mint",
    status: "Active now",
    preview: "I'd love to hear more about your ideas!",
    time: "New",
    unread: true,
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
    id: "avery",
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
  | "All"
  | "Unread"
  | "Rooms"
  | "People"
  | "Favorites"
  | "Hidden"
  | "Blocked & reported";
const filters: Filter[] = [
  "All",
  "Unread",
  "Rooms",
  "People",
  "Favorites",
  "Hidden",
  "Blocked & reported",
];

function ScrollArea({
  viewportRef,
  enabled = true,
  children,
  ...props
}: HTMLAttributes<HTMLDivElement> & {
  viewportRef?: RefObject<HTMLElement | null>;
  enabled?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);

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
    <div ref={ref} {...props}>
      <div className="scroll-content">{children}</div>
    </div>
  );
}

function SidebarContent({
  controls,
  children,
}: {
  controls: ReactNode;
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
        <div ref={controlsRef} className="sidebar-controls">
          {controls}
        </div>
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
  children,
}: {
  name: string;
  content: ReactNode;
  listButton?: boolean;
  alignEnd?: boolean;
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
              listButton ? "chat-list-actions" : "person-avatar-button"
            }
            aria-label={`Actions for ${name}`}
          >
            {content}
          </MenuButton>
          <MenuItems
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

const avatarStyle = new Style(lorelei);
const avatarImages = new Map<string, string>();

function personAvatar(name: string) {
  const seed = name.split(" ")[0];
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

function Avatar({ chat, small = false }: { chat: Chat; small?: boolean }) {
  return (
    <span
      className={`avatar ${chat.color} ${small ? "avatar-small" : ""}`}
      aria-hidden="true"
    >
      {chat.kind === "room" ? (
        <Hash size={small ? 15 : 21} />
      ) : (
        <img src={personAvatar(chat.name)} alt="" />
      )}
      {chat.kind === "person" && (
        <span className={`status-dot ${statusColor(chat.status)}`} />
      )}
    </span>
  );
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

function currentTimestamp() {
  return new Date().toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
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

function App() {
  const [chats, setChats] = useState(initialChats);
  const [selectedId, setSelectedId] = useState("lounge");
  const [filter, setFilter] = useState<Filter>("All");
  const [query, setQuery] = useState("");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [mobileChat, setMobileChat] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [membersOpen, setMembersOpen] = useState(false);
  const [selectedMemberCategories, setSelectedMemberCategories] =
    useState<MemberCategory[]>(allMemberCategories);
  const [minimumAge, setMinimumAge] = useState("");
  const [maximumAge, setMaximumAge] = useState("");
  const [showMessageSearch, setShowMessageSearch] = useState(false);
  const [messageQuery, setMessageQuery] = useState("");
  const [reactions, setReactions] = useState<Record<string, string[]>>({});
  const [favorites, setFavorites] = useState<string[]>(["Maya Jensen"]);
  const [favoriteRooms, setFavoriteRooms] = useState<string[]>([]);
  const [hiddenChats, setHiddenChats] = useState<string[]>([]);
  const [blockedPeople, setBlockedPeople] = useState<string[]>(["Sam Rivera"]);
  const [reports, setReports] = useState<Record<string, MockReport>>({
    "Jamie Lee": { scope: "person" },
  });
  const reportedPeople = Object.keys(reports);
  const [profileName, setProfileName] = useState<string | null>(null);
  const [reportName, setReportName] = useState<string | null>(null);
  const [reportDraft, setReportDraft] = useState<
    ({ personName: string } & MockReport) | null
  >(null);
  const messagesRef = useRef<HTMLElement>(null);
  const composerRef = useRef<HTMLInputElement>(null);
  const messageSearchRef = useRef<HTMLInputElement>(null);
  const messageSearchButtonRef = useRef<HTMLButtonElement>(null);
  const membersToggleRef = useRef<HTMLButtonElement>(null);
  const membersCloseRef = useRef<HTMLButtonElement>(null);
  const selected =
    chats.find((chat) => chat.id === selectedId) ?? initialChats[0];
  const profile = profileName ? personProfiles[profileName] : undefined;
  const CountryFlag = profile ? countryFlags[profile.country] : undefined;
  const profileMember = profileName
    ? Object.values(roomMembers)
        .flat()
        .find((member) => member.name === profileName)
    : undefined;
  const profileAge = profileMember?.age ?? profile?.age;
  const profileGender = profileMember?.gender ?? profile?.gender;
  const GenderIcon = profileGender
    ? memberCategoryIcons[profileGender]
    : undefined;
  const profileStatus = chats.find(
    (chat) => chat.kind === "person" && chat.name === profileName,
  )?.status;
  useLayoutEffect(() => {
    const container = messagesRef.current;
    if (container) container.scrollTop = container.scrollHeight;
  }, [
    selectedId,
    selected.messages.length,
    selected.events?.length,
    mobileChat,
  ]);
  useLayoutEffect(() => {
    if (showMessageSearch) messageSearchRef.current?.focus();
  }, [showMessageSearch]);
  useLayoutEffect(() => {
    if (membersOpen && selected.kind === "room") {
      membersCloseRef.current?.focus();
    }
  }, [membersOpen, selected.kind]);
  const normalizedMessageQuery = messageQuery.trim().toLowerCase();
  const requestMessage: Message | undefined = selected.contact && {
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
    : selected.messages;
  const events = selected.kind === "person" ? (selected.events ?? []) : [];
  const chatReported =
    selected.kind === "person" && reportedPeople.includes(selected.name);
  const chatBlocked =
    selected.kind === "person" && blockedPeople.includes(selected.name);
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
  const members =
    selected.kind === "room" ? (roomMembers[selected.id] ?? []) : [];
  const visibleMembers = members.filter(
    (member) =>
      selectedMemberCategories.includes(
        member.moderator ? "Moderators" : member.gender,
      ) &&
      (!minimumAge || member.age >= Number(minimumAge)) &&
      (!maximumAge || member.age <= Number(maximumAge)),
  );
  const visibleChats = chats.filter((chat) => {
    const blocked =
      chat.kind === "person" &&
      (blockedPeople.includes(chat.name) || reportedPeople.includes(chat.name));
    const hidden = hiddenChats.includes(chat.id);
    const matchesFilter =
      filter === "Hidden"
        ? hidden
        : !hidden &&
          (filter === "Blocked & reported"
            ? blocked
            : !blocked &&
              (filter === "All" ||
                (filter === "Unread" && chat.unread) ||
                (filter === "Rooms" && chat.kind === "room") ||
                (filter === "People" && chat.kind === "person") ||
                (filter === "Favorites" &&
                  (chat.kind === "person"
                    ? favorites.includes(chat.name)
                    : favoriteRooms.includes(chat.id)))));
    return (
      matchesFilter &&
      chat.name.toLowerCase().includes(query.trim().toLowerCase())
    );
  });

  function openChat(id: string) {
    setSelectedId(id);
    setMobileChat(true);
    setShowMessageSearch(false);
    setMessageQuery("");
    setChats((current) =>
      current.map((chat) =>
        chat.id === id ? { ...chat, unread: false } : chat,
      ),
    );
  }

  function openPersonChat(personName: string) {
    setMembersOpen(false);
    const existing = chats.find(
      (chat) => chat.kind === "person" && chat.name === personName,
    );
    if (existing) {
      openChat(existing.id);
      return;
    }
    const id = `person-${crypto.randomUUID()}`;
    setChats((current) => [...current, newPersonChat(personName, id)]);
    openChat(id);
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
    personName: string,
    kind: ChatEvent["kind"],
    messageText?: string,
    sourceRoom?: string,
  ) {
    const sentAt = currentTimestamp();
    const newChatId = `person-${crypto.randomUUID()}`;
    setChats((current) => {
      const event = { kind, sentAt, messageText, sourceRoom };
      if (
        !current.some(
          (chat) => chat.kind === "person" && chat.name === personName,
        )
      ) {
        return [
          ...current,
          {
            ...newPersonChat(personName, newChatId),
            events: [{ ...event, afterMessage: 0 }],
          },
        ];
      }
      return current.map((chat) =>
        chat.kind === "person" && chat.name === personName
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

  function unhidePersonChat(personName: string) {
    const ids = chats
      .filter((chat) => chat.kind === "person" && chat.name === personName)
      .map((chat) => chat.id);
    setHiddenChats((current) => current.filter((id) => !ids.includes(id)));
  }

  function changeBlocked(
    personName: string,
    blocked: boolean,
    sourceRoom?: string,
  ) {
    appendChatEvent(
      personName,
      blocked ? "blocked" : "unblocked",
      undefined,
      sourceRoom,
    );
    setBlockedPeople((current) =>
      blocked
        ? [...current, personName]
        : current.filter((name) => name !== personName),
    );
    if (blocked) {
      unhidePersonChat(personName);
      setFavorites((current) => current.filter((name) => name !== personName));
    }
  }

  function hideChatAction(chatId: string) {
    const hidden = hiddenChats.includes(chatId);
    return (
      <MenuItem>
        <button
          type="button"
          onClick={() =>
            setHiddenChats((current) =>
              hidden
                ? current.filter((id) => id !== chatId)
                : [...current, chatId],
            )
          }
        >
          {hidden ? "Unhide chat" : "Hide chat"}
        </button>
      </MenuItem>
    );
  }

  function personActions(
    personName: string,
    content: ReactNode,
    options?: { sourceRoom?: string; listButton?: boolean; chatId?: string },
  ) {
    const reported = reportedPeople.includes(personName);
    const blocked = blockedPeople.includes(personName) || reported;
    const favorite = favorites.includes(personName);
    const sourceRoom = options?.sourceRoom;

    return (
      <ActionMenu
        name={personName}
        content={content}
        listButton={options?.listButton}
        alignEnd={options?.listButton && Boolean(sourceRoom)}
      >
        <MenuItem>
          <button type="button" onClick={() => setProfileName(personName)}>
            View profile
          </button>
        </MenuItem>
        {!blocked && (
          <MenuItem>
            <button
              type="button"
              onClick={() => {
                if (!favorite) {
                  const id = `person-${crypto.randomUUID()}`;
                  setChats((current) =>
                    current.some(
                      (chat) =>
                        chat.kind === "person" && chat.name === personName,
                    )
                      ? current
                      : [...current, newPersonChat(personName, id)],
                  );
                }
                setFavorites((current) =>
                  favorite
                    ? current.filter((name) => name !== personName)
                    : [...current, personName],
                );
              }}
            >
              {favorite ? "Remove favorite" : "Add favorite"}
            </button>
          </MenuItem>
        )}
        {!blocked && options?.chatId && hideChatAction(options.chatId)}
        {reported ? (
          <MenuItem>
            <button type="button" onClick={() => setReportName(personName)}>
              View report
            </button>
          </MenuItem>
        ) : (
          <>
            <MenuItem>
              <button
                type="button"
                onClick={() => changeBlocked(personName, !blocked, sourceRoom)}
              >
                {blocked ? "Unblock" : "Block"}
              </button>
            </MenuItem>
            <MenuItem>
              <button
                type="button"
                onClick={() =>
                  setReportDraft({ personName, scope: "person", sourceRoom })
                }
              >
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
    const input = composerRef.current;
    const draft = drafts[selectedId] ?? "";
    const start = input?.selectionStart ?? draft.length;
    const end = input?.selectionEnd ?? start;
    setDrafts((current) => ({
      ...current,
      [selectedId]: draft.slice(0, start) + emoji + draft.slice(end),
    }));
    if (window.matchMedia("(pointer: fine)").matches) {
      requestAnimationFrame(() => {
        input?.focus();
        input?.setSelectionRange(start + emoji.length, start + emoji.length);
      });
    }
  }

  function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = (drafts[selectedId] ?? "").trim();
    if (!text || chatReadOnly || pendingRequest || declinedRequest) return;
    const sentAt = currentTimestamp();
    setShowMessageSearch(false);
    setMessageQuery("");
    setChats((current) =>
      current.map((chat): Chat =>
        chat.id === selectedId
          ? {
              ...chat,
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
              messages:
                chat.kind === "person" &&
                !chat.contact &&
                chat.contactState !== "accepted"
                  ? chat.messages
                  : [
                      ...chat.messages,
                      { author: "Alex", text, own: true, sentAt },
                    ],
            }
          : chat,
      ),
    );
    setDrafts((current) => ({ ...current, [selectedId]: "" }));
  }

  return (
    <div className="app-shell">
      <header className="site-header" aria-label="Winkly">
        <div className="header-group">
          <div className="brand-mark" aria-label="Winkly">
            <MessagesSquare size={24} aria-hidden="true" />
          </div>
        </div>
        <div className="header-group">
          <Popover className="header-popover">
            <PopoverButton
              className="header-control"
              aria-label="Notifications"
            >
              <Bell size={21} />
            </PopoverButton>
            <PopoverPanel
              anchor="bottom end"
              className="dropdown-panel header-panel"
            >
              <h2>Notifications</h2>
              <p>No notifications yet.</p>
            </PopoverPanel>
          </Popover>
          <Popover className="header-popover">
            <PopoverButton
              className="header-control header-profile"
              aria-label="Profile"
            >
              A
            </PopoverButton>
            <PopoverPanel
              anchor="bottom end"
              className="dropdown-panel header-panel"
            >
              <h2>Alex Morgan</h2>
              <p>Just here to chat</p>
            </PopoverPanel>
          </Popover>
        </div>
      </header>
      <main
        className={`app ${mobileChat ? "show-chat" : ""} ${sidebarCollapsed ? "sidebar-collapsed" : ""} ${selected.kind === "room" && membersOpen ? "show-room-members" : ""}`}
      >
        <aside id="chat-sidebar" className="sidebar" aria-label="Chats">
          <div className="sidebar-heading">
            <h1>Chats</h1>
            <button
              type="button"
              className="heading-icon"
              aria-label="Collapse chats"
              aria-controls="chat-sidebar"
              aria-expanded="true"
              onClick={() => {
                setSidebarCollapsed(true);
                setMobileChat(true);
              }}
            >
              <PanelLeftClose size={21} />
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
                <nav className="filters" aria-label="Filter chats">
                  {filters.map((item) => (
                    <button
                      type="button"
                      key={item}
                      className={filter === item ? "active" : ""}
                      aria-pressed={filter === item}
                      onClick={() => setFilter(item)}
                    >
                      {item}
                    </button>
                  ))}
                </nav>
              </>
            }
          >
            {visibleChats.map((chat) => (
              <div className="chat-list-item" key={chat.id}>
                <button
                  type="button"
                  className={`chat-row ${selectedId === chat.id ? "selected" : ""}`}
                  onClick={() => openChat(chat.id)}
                >
                  {selectedId === chat.id && (
                    <span className="sr-only desktop-current">
                      Current chat
                    </span>
                  )}
                  {chat.kind === "person" && (
                    <span className="sr-only">{chat.status}</span>
                  )}
                  <Avatar chat={chat} />
                  <span className="row-copy">
                    <span className="row-top">
                      <span className="row-name">
                        <strong>{chat.name}</strong>
                        {(chat.kind === "person"
                          ? favorites.includes(chat.name)
                          : favoriteRooms.includes(chat.id)) && (
                          <span
                            className="favorite-tag"
                            role="img"
                            aria-label="Favorite"
                            title="Favorite"
                          >
                            <Star size={14} aria-hidden="true" />
                          </span>
                        )}
                        {chat.kind === "person" &&
                          (blockedPeople.includes(chat.name) ||
                            reportedPeople.includes(chat.name)) && (
                            <span
                              className="blocked-tag"
                              role="img"
                              aria-label="Blocked"
                              title="Blocked"
                            >
                              <Ban size={14} aria-hidden="true" />
                            </span>
                          )}
                        {chat.kind === "person" &&
                          reportedPeople.includes(chat.name) && (
                            <span
                              className="reported-tag"
                              role="img"
                              aria-label="Reported and blocked"
                              title="Reported and blocked"
                            >
                              <Flag size={14} aria-hidden="true" />
                            </span>
                          )}
                      </span>
                      <span className="row-time">{chat.time}</span>
                    </span>
                    <span className="row-bottom">
                      <span>{chat.preview}</span>
                      {chat.unread && (
                        <span className="unread-dot" aria-label="Unread" />
                      )}
                    </span>
                  </span>
                </button>
                {chat.kind === "person" ? (
                  personActions(
                    chat.name,
                    <MoreHorizontal size={20} aria-hidden="true" />,
                    { listButton: true, chatId: chat.id },
                  )
                ) : (
                  <ActionMenu
                    name={chat.name}
                    content={<MoreHorizontal size={20} aria-hidden="true" />}
                    listButton
                  >
                    <MenuItem>
                      <button
                        type="button"
                        onClick={() =>
                          setFavoriteRooms((current) =>
                            current.includes(chat.id)
                              ? current.filter((id) => id !== chat.id)
                              : [...current, chat.id],
                          )
                        }
                      >
                        {favoriteRooms.includes(chat.id)
                          ? "Remove favorite"
                          : "Add favorite"}
                      </button>
                    </MenuItem>
                    {hideChatAction(chat.id)}
                  </ActionMenu>
                )}
              </div>
            ))}
            {visibleChats.length === 0 && (
              <p className="empty-list">
                {query.trim()
                  ? "No chats found."
                  : filter === "Favorites"
                    ? "No favorites yet."
                    : filter === "Hidden"
                      ? "No hidden chats."
                      : filter === "Blocked & reported"
                        ? "No blocked or reported people."
                        : "No chats found."}
              </p>
            )}
          </SidebarContent>
        </aside>

        <section
          className="conversation"
          aria-label={`Conversation with ${selected.name}`}
        >
          <header
            className={`conversation-header ${showMessageSearch ? "searching" : ""}`}
          >
            <button
              type="button"
              className="icon-button back-button"
              onClick={() => {
                setMobileChat(false);
                setSidebarCollapsed(false);
                setShowMessageSearch(false);
                setMessageQuery("");
                setMembersOpen(false);
              }}
              aria-label="Back to chats"
            >
              <ArrowLeft size={22} />
            </button>
            {sidebarCollapsed && (
              <button
                type="button"
                className="icon-button expand-sidebar"
                aria-label="Expand chats"
                aria-controls="chat-sidebar"
                aria-expanded="false"
                onClick={() => setSidebarCollapsed(false)}
              >
                <PanelLeftOpen size={21} />
              </button>
            )}
            {selected.kind === "person" ? (
              personActions(selected.name, <Avatar chat={selected} small />)
            ) : (
              <Avatar chat={selected} small />
            )}
            <div className="header-name">
              <h2>{selected.name}</h2>
              <p>{selected.status}</p>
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
                  Search in {selected.name}
                </label>
                <input
                  id="message-search"
                  ref={messageSearchRef}
                  value={messageQuery}
                  onChange={(event) => setMessageQuery(event.target.value)}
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
            {selected.kind === "room" && !membersOpen && (
              <button
                type="button"
                ref={membersToggleRef}
                className="icon-button"
                onPointerDown={(event) => {
                  if (showMessageSearch && !messageQuery.trim()) {
                    event.preventDefault();
                  }
                }}
                onClick={() => {
                  if (showMessageSearch && !messageQuery.trim()) {
                    setShowMessageSearch(false);
                  }
                  setMembersOpen(true);
                }}
                aria-label="Expand room members"
                aria-controls="room-members-sidebar"
                aria-expanded={false}
              >
                <UsersRound size={21} aria-hidden="true" />
              </button>
            )}
          </header>
          <ScrollArea
            className="messages"
            viewportRef={messagesRef}
            aria-live="polite"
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
                  personActions(selected.name, <Avatar chat={selected} />)
                ) : (
                  <Avatar chat={selected} />
                )}
                <h3>{selected.name}</h3>
                {selected.kind === "room" ? (
                  <p>A place for good conversations</p>
                ) : (
                  <p className="intro-detail">
                    {selected.contact
                      ? `${selected.contact.initiator === "you" ? "You" : selected.name} requested contact · ${selected.contact.when}`
                      : chatReadOnly || declinedRequest
                        ? "You haven't exchanged messages."
                        : needsIntroduction
                          ? "Send a message request. You can chat after they accept."
                          : `Say hello to ${selected.name.split(" ")[0]}.`}
                  </p>
                )}
                {selected.kind === "person" && selected.contact && (
                  <blockquote className="intro-request">
                    {selected.contact.message}
                  </blockquote>
                )}
              </div>
            )}
            {!normalizedMessageQuery &&
              events.map((event, index) =>
                event.afterMessage === 0 ? (
                  <ConversationEvent
                    key={index}
                    event={event}
                    name={selected.name}
                  />
                ) : null,
              )}
            {visibleMessages.map((message, index) => {
              const previous = visibleMessages[index - 1];
              const next = visibleMessages[index + 1];
              const originalIndex = selected.messages.indexOf(message);
              const messageKey = `${selected.id}:${originalIndex < 0 ? "request" : originalIndex}`;
              const messageReactions = reactions[messageKey] ?? [];
              const personName =
                selected.kind === "person"
                  ? selected.name
                  : (chats.find(
                      (chat) =>
                        chat.kind === "person" &&
                        chat.name.split(" ")[0] === message.author,
                    )?.name ?? message.author);
              const reported = reportedPeople.includes(personName);
              const continues =
                previous?.author === message.author &&
                previous.own === message.own &&
                !message.time &&
                (normalizedMessageQuery ||
                  !events.some(
                    (event) => event.afterMessage === originalIndex,
                  ));
              const followedBySame =
                next?.author === message.author &&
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
                  >
                    {message.time && (
                      <div className="timestamp">{message.time}</div>
                    )}
                    <div className={`message-line ${message.own ? "own" : ""}`}>
                      {!message.own &&
                        (followedBySame ? (
                          <span
                            className="message-avatar avatar-placeholder"
                            aria-hidden="true"
                          />
                        ) : (
                          personActions(
                            personName,
                            <span
                              className={`message-avatar ${selected.kind === "person" ? selected.color : ""}`}
                              aria-hidden="true"
                            >
                              <img src={personAvatar(message.author)} alt="" />
                            </span>,
                            {
                              sourceRoom:
                                selected.kind === "room"
                                  ? selected.name
                                  : undefined,
                            },
                          )
                        ))}
                      <div className="message-content">
                        {!message.own &&
                          selected.kind === "room" &&
                          !continues && (
                            <span className="sender-name">
                              {message.author}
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
                              aria-label={`Open private chat with ${personName}: ${message.text}`}
                              aria-describedby={`sent-at-${messageKey}`}
                              onClick={() => openPersonChat(personName)}
                            >
                              {message.text}
                            </button>
                          ) : (
                            <div
                              className="bubble"
                              tabIndex={0}
                              aria-describedby={`sent-at-${messageKey}`}
                              onClick={(event) => event.currentTarget.focus()}
                            >
                              {message.text}
                            </div>
                          )}
                          <div
                            className={`message-actions ${chatReadOnly && !message.own ? "read-only-actions" : ""}`}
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
                                role="group"
                                aria-label={
                                  chatReadOnly
                                    ? "Message actions"
                                    : "Message reactions and actions"
                                }
                              >
                                {!chatReadOnly && (
                                  <>
                                    {["👍", "❤️", "😆", "😮"].map((emoji) => (
                                      <button
                                        key={emoji}
                                        type="button"
                                        aria-label={`React with ${emoji}`}
                                        aria-pressed={messageReactions.includes(
                                          emoji,
                                        )}
                                        onClick={() =>
                                          toggleReaction(messageKey, emoji)
                                        }
                                      >
                                        {emoji}
                                      </button>
                                    ))}
                                    <Popover>
                                      <PopoverButton aria-label="Choose another reaction">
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
                                  </>
                                )}
                                <button
                                  type="button"
                                  disabled={reported}
                                  aria-label="Report message"
                                  title={
                                    reported
                                      ? "A report is already active for this person"
                                      : "Report message"
                                  }
                                  onClick={() =>
                                    setReportDraft({
                                      personName,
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
                        {!message.own && messageReactions.length > 0 && (
                          <div
                            className="message-reactions"
                            aria-label="Your reactions"
                          >
                            {messageReactions.map((emoji) => (
                              <button
                                key={emoji}
                                type="button"
                                disabled={chatReadOnly}
                                aria-label={
                                  chatReadOnly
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
                          name={selected.name}
                        />
                      ) : null,
                    )}
                </Fragment>
              );
            })}
          </ScrollArea>
          {chatReadOnly ? (
            <div className="read-only-notice" role="status">
              {(chatReported || chatBlocked) && (
                <div>
                  <p>
                    {chatReported
                      ? `You reported and blocked ${selected.name}.`
                      : `You blocked ${selected.name}.`}
                  </p>
                  <button
                    type="button"
                    className="contact-status-action"
                    onClick={() =>
                      chatReported
                        ? setReportName(selected.name)
                        : changeBlocked(selected.name, false)
                    }
                  >
                    {chatReported ? "View report" : "Unblock"}
                  </button>
                </div>
              )}
              {blockedByPerson && (
                <p>{selected.name} blocked you. Only they can unblock you.</p>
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
                <p>Request sent. Awaiting a response from {selected.name}.</p>
              )}
            </div>
          ) : declinedRequest ? (
            <div className="request-notice" role="status">
              <p>You declined this request.</p>
              <div className="request-actions">
                <button type="button" onClick={() => respondToRequest(true)}>
                  Allow messages
                </button>
              </div>
            </div>
          ) : (
            <form className="composer" onSubmit={sendMessage}>
              <AttachmentPicker key={selectedId} onEmoji={insertEmoji} />
              <label className="sr-only" htmlFor="message">
                Message {selected.name}
              </label>
              <input
                id="message"
                ref={composerRef}
                value={drafts[selectedId] ?? ""}
                onChange={(event) =>
                  setDrafts((current) => ({
                    ...current,
                    [selectedId]: event.target.value,
                  }))
                }
                placeholder={
                  needsIntroduction
                    ? "Say hello or mention a shared interest..."
                    : "Write a message..."
                }
                autoComplete="off"
              />
              <button
                type="submit"
                className="send-button"
                disabled={!(drafts[selectedId] ?? "").trim()}
                aria-label={
                  needsIntroduction ? "Send message request" : "Send message"
                }
              >
                <Send size={20} />
              </button>
            </form>
          )}
        </section>
        {selected.kind === "room" && membersOpen && (
          <aside
            id="room-members-sidebar"
            className="sidebar room-sidebar"
            aria-label="Room members"
          >
            <div className="sidebar-heading">
              <h2>People</h2>
              <button
                type="button"
                ref={membersCloseRef}
                className="heading-icon"
                aria-label="Collapse room members"
                aria-controls="room-members-sidebar"
                aria-expanded="true"
                onClick={() => {
                  setMembersOpen(false);
                  requestAnimationFrame(() =>
                    membersToggleRef.current?.focus(),
                  );
                }}
              >
                <PanelRightClose size={21} />
              </button>
            </div>
            <SidebarContent
              controls={
                <>
                  <div className="member-filters">
                    <fieldset className="member-categories">
                      <legend>Show people</legend>
                      <div className="member-category-choices">
                        <label>
                          <input
                            type="checkbox"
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
                                event.target.checked ? allMemberCategories : [],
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
                                checked={selectedMemberCategories.includes(
                                  name,
                                )}
                                onChange={(event) => {
                                  const checked = event.target.checked;
                                  setSelectedMemberCategories((current) =>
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
                    <div className="age-filters">
                      <label>
                        Min age
                        <input
                          type="number"
                          min="18"
                          max="120"
                          placeholder="18"
                          value={minimumAge}
                          onChange={(event) =>
                            setMinimumAge(event.target.value)
                          }
                        />
                      </label>
                      <label>
                        Max age
                        <input
                          type="number"
                          min="18"
                          max="120"
                          placeholder="Any"
                          value={maximumAge}
                          onChange={(event) =>
                            setMaximumAge(event.target.value)
                          }
                        />
                      </label>
                    </div>
                  </div>
                  <p className="member-count" aria-live="polite">
                    {visibleMembers.length} of {members.length} people
                  </p>
                </>
              }
            >
              {visibleMembers.map((member) => {
                const Icon =
                  memberCategoryIcons[
                    member.moderator ? "Moderators" : member.gender
                  ];
                return (
                  <div className="chat-list-item" key={member.name}>
                    <button
                      type="button"
                      className={`chat-row member-row ${member.moderator ? "moderator-row" : ""} ${member.own ? "own-member-row" : ""}`}
                      disabled={member.own}
                      onClick={() => openPersonChat(member.name)}
                    >
                      <span
                        className={`avatar ${member.moderator ? "moderator-avatar" : member.color}`}
                        aria-hidden="true"
                      >
                        <img src={personAvatar(member.name)} alt="" />
                      </span>
                      <span className="row-copy">
                        <span className="row-top">
                          <strong>{member.name}</strong>
                          {member.own && (
                            <span className="own-member-badge">You</span>
                          )}
                        </span>
                        <span className="row-bottom">
                          <span className="member-category-label">
                            <Icon size={15} aria-hidden="true" />
                            {member.moderator
                              ? "Moderator"
                              : member.gender} · {member.age}
                          </span>
                        </span>
                      </span>
                    </button>
                    {!member.own &&
                      personActions(
                        member.name,
                        <MoreHorizontal size={20} aria-hidden="true" />,
                        { listButton: true, sourceRoom: selected.name },
                      )}
                  </div>
                );
              })}
              {visibleMembers.length === 0 && (
                <p className="empty-list">No people match these filters.</p>
              )}
            </SidebarContent>
          </aside>
        )}
      </main>
      <Dialog
        open={profileName !== null}
        onClose={() => setProfileName(null)}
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
                    src={personAvatar(profileName)}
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
                <DialogTitle>{profileName}</DialogTitle>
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
        open={reportName !== null}
        onClose={() => setReportName(null)}
        className="profile-dialog"
      >
        <DialogBackdrop className="profile-backdrop" />
        <DialogScrollArea>
          <DialogPanel className="profile-panel report-panel">
            <CloseButton className="dialog-close" aria-label="Close">
              <X size={20} aria-hidden="true" />
            </CloseButton>
            <DialogTitle>Report about {reportName}</DialogTitle>
            <p>
              {reportName && reports[reportName]?.scope === "message"
                ? "You reported a message."
                : "You reported this person."}{" "}
              Withdrawing the report will also unblock them.
            </p>
            {reportName && reports[reportName]?.sourceRoom && (
              <div className="report-detail">
                <span className="report-detail-label">General chat</span>
                <span>{reports[reportName].sourceRoom}</span>
              </div>
            )}
            {reportName && reports[reportName]?.messageText && (
              <div className="report-detail">
                <h3 className="report-detail-label">Reported message</h3>
                <blockquote className="report-quote">
                  {reports[reportName].messageText}
                </blockquote>
              </div>
            )}
            <div className="report-buttons">
              <button
                type="button"
                onClick={() => {
                  if (!reportName) return;
                  const report = reports[reportName];
                  if (!report) return;
                  appendChatEvent(
                    reportName,
                    report.scope === "person"
                      ? "person-report-withdrawn"
                      : "message-report-withdrawn",
                    report.messageText,
                  );
                  setReports((current) => {
                    const next = { ...current };
                    delete next[reportName];
                    return next;
                  });
                  setBlockedPeople((current) =>
                    current.filter((name) => name !== reportName),
                  );
                  setReportName(null);
                }}
              >
                Withdraw and unblock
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
            <p>Reporting {reportDraft?.personName} will also block them.</p>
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
                onClick={() => {
                  if (!reportDraft) return;
                  const { personName, scope, messageText, sourceRoom } =
                    reportDraft;
                  appendChatEvent(
                    personName,
                    scope === "person" ? "person-reported" : "message-reported",
                    messageText,
                    sourceRoom,
                  );
                  setReports((current) => ({
                    ...current,
                    [personName]: { scope, messageText, sourceRoom },
                  }));
                  unhidePersonChat(personName);
                  setFavorites((current) =>
                    current.filter((name) => name !== personName),
                  );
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

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
