import {
  StrictMode,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type HTMLAttributes,
  type RefObject,
  type SyntheticEvent,
} from "react";
import { createRoot } from "react-dom/client";
import { Avatar as DiceBearAvatar, Style } from "@dicebear/core";
import lorelei from "@dicebear/styles/lorelei.json";
import { OverlayScrollbars } from "overlayscrollbars";
import {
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
  Bell,
  Hash,
  MessagesSquare,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Send,
  SmilePlus,
  X,
} from "lucide-react";
import "./style.css";

type Message = {
  author: string;
  text: string;
  own?: boolean;
  time?: string;
  sentAt: string;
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
  messages: Message[];
};

const initialChats: Chat[] = [
  {
    id: "lounge",
    name: "The Lounge",
    kind: "room",
    initials: "TL",
    color: "lavender",
    status: "24 people here",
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
  },
  {
    id: "creative",
    name: "Creative Corner",
    kind: "room",
    initials: "CC",
    color: "gold",
    status: "8 people here",
    preview: "Jules: Love this idea",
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
  },
  {
    id: "nora",
    name: "Nora Hansen",
    kind: "person",
    initials: "NH",
    color: "peach",
    status: "Active 2 hours ago",
    preview: "That sounds lovely!",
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
    ],
  },
  {
    id: "jamie",
    name: "Jamie Lee",
    kind: "person",
    initials: "JL",
    color: "mint",
    status: "Active yesterday",
    preview: "You: Talk soon!",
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
    ],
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

type Filter = "All" | "Unread" | "Rooms" | "People";
const filters: Filter[] = ["All", "Unread", "Rooms", "People"];

function ScrollArea({
  viewportRef,
  children,
  ...props
}: HTMLAttributes<HTMLDivElement> & {
  viewportRef?: RefObject<HTMLElement | null>;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!ref.current) return;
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
  }, [viewportRef]);

  return (
    <div ref={ref} {...props}>
      <div className="scroll-content">{children}</div>
    </div>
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
        className="attachment-panel"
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
              <Tab>GIFs</Tab>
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
                <ScrollArea className="gif-grid" aria-label="Example GIFs">
                  {gifs.map((name, index) => (
                    <div
                      key={name}
                      className={`gif-example gif-example-${index % 4}`}
                    >
                      {name}
                    </div>
                  ))}
                  {gifs.length === 0 && (
                    <p className="picker-empty">No example GIFs found.</p>
                  )}
                </ScrollArea>
                <p className="picker-note">
                  Example GIFs only · Nothing is connected
                </p>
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
                <p className="picker-note">
                  Visual preview only · Videos aren’t attached or loaded
                </p>
              </TabPanel>
            </TabPanels>
          </TabGroup>
        )}
      </PopoverPanel>
    </Popover>
  );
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
        <span
          className={`status-dot ${chat.status === "Active now" ? "online" : chat.status === "Offline" ? "offline" : "inactive"}`}
        />
      )}
    </span>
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
  const [showMessageSearch, setShowMessageSearch] = useState(false);
  const [messageQuery, setMessageQuery] = useState("");
  const [reactions, setReactions] = useState<Record<string, string[]>>({});
  const [favorites, setFavorites] = useState<string[]>([]);
  const [blockedPeople, setBlockedPeople] = useState<string[]>([]);
  const [profileName, setProfileName] = useState<string | null>(null);
  const messagesRef = useRef<HTMLElement>(null);
  const composerRef = useRef<HTMLInputElement>(null);
  const messageSearchRef = useRef<HTMLInputElement>(null);
  const messageSearchButtonRef = useRef<HTMLButtonElement>(null);
  const selected =
    chats.find((chat) => chat.id === selectedId) ?? initialChats[0];
  useLayoutEffect(() => {
    const container = messagesRef.current;
    if (container) container.scrollTop = container.scrollHeight;
  }, [selectedId, selected.messages.length, mobileChat]);
  useLayoutEffect(() => {
    if (showMessageSearch) messageSearchRef.current?.focus();
  }, [showMessageSearch]);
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
  const visibleChats = chats.filter((chat) => {
    const matchesFilter =
      filter === "All" ||
      (filter === "Unread" && chat.unread) ||
      (filter === "Rooms" && chat.kind === "room") ||
      (filter === "People" && chat.kind === "person");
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
    if (!text) return;
    const sentAt = new Date().toLocaleString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
    setShowMessageSearch(false);
    setMessageQuery("");
    setChats((current) =>
      current.map((chat): Chat =>
        chat.id === selectedId
          ? {
              ...chat,
              contact:
                chat.kind === "person" && !chat.contact
                  ? {
                      initiator: "you",
                      when: "Just now",
                      message: text,
                      sentAt,
                    }
                  : chat.contact,
              preview: `You: ${text}`,
              time: "Now",
              messages:
                chat.kind === "person" && !chat.contact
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
          <div className="brand-mark" aria-label="Winkly prototype">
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
            <PopoverPanel className="header-panel">
              <h2>Notifications</h2>
              <p>No notifications yet.</p>
              <small>Prototype only · Nothing is connected</small>
            </PopoverPanel>
          </Popover>
          <Popover className="header-popover">
            <PopoverButton
              className="header-control header-profile"
              aria-label="Profile"
            >
              A
            </PopoverButton>
            <PopoverPanel className="header-panel">
              <h2>Alex Morgan</h2>
              <p>Just here to chat</p>
              <small>Prototype profile · Nothing is connected</small>
            </PopoverPanel>
          </Popover>
        </div>
      </header>
      <main
        className={`app ${mobileChat ? "show-chat" : ""} ${sidebarCollapsed ? "sidebar-collapsed" : ""}`}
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
          <ScrollArea className="chat-list">
            {visibleChats.map((chat) => (
              <button
                type="button"
                key={chat.id}
                className={`chat-row ${selectedId === chat.id ? "selected" : ""}`}
                onClick={() => openChat(chat.id)}
              >
                {selectedId === chat.id && (
                  <span className="sr-only desktop-current">Current chat</span>
                )}
                {chat.kind === "person" && (
                  <span className="sr-only">{chat.status}</span>
                )}
                <Avatar chat={chat} />
                <span className="row-copy">
                  <span className="row-top">
                    <strong>{chat.name}</strong>
                    <span>{chat.time}</span>
                  </span>
                  <span className="row-bottom">
                    <span>{chat.preview}</span>
                    {chat.unread && (
                      <span className="unread-dot" aria-label="Unread" />
                    )}
                  </span>
                </span>
              </button>
            ))}
            {visibleChats.length === 0 && (
              <p className="empty-list">No chats found.</p>
            )}
          </ScrollArea>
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
            <Avatar chat={selected} small />
            <div className="header-name">
              <h2>{selected.name}</h2>
              <p>{selected.status}</p>
            </div>
            {showMessageSearch ? (
              <div className="message-search">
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
                <Avatar chat={selected} />
                <h3>{selected.name}</h3>
                {selected.kind === "room" ? (
                  <p>A place for good conversations</p>
                ) : (
                  <p className="intro-detail">
                    {selected.contact
                      ? `${selected.contact.initiator === "you" ? "You" : selected.name} requested contact · ${selected.contact.when}`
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
              const blocked = blockedPeople.includes(personName);
              const favorite = favorites.includes(personName);
              const continues =
                previous?.author === message.author &&
                previous.own === message.own &&
                !message.time;
              const followedBySame =
                next?.author === message.author &&
                next.own === message.own &&
                !next.time;
              return (
                <div
                  className={`message-group ${continues ? "continuation" : ""} ${followedBySame ? "has-next" : ""}`}
                  key={messageKey}
                >
                  {message.time && (
                    <div className="timestamp">{message.time}</div>
                  )}
                  <div className={`message-line ${message.own ? "own" : ""}`}>
                    {!message.own && (
                      <span
                        className={`message-avatar ${followedBySame ? "avatar-placeholder" : ""} ${selected.kind === "person" ? selected.color : ""}`}
                        aria-hidden="true"
                      >
                        <img src={personAvatar(message.author)} alt="" />
                      </span>
                    )}
                    <div className="message-content">
                      {!message.own &&
                        selected.kind === "room" &&
                        !continues && (
                          <span className="sender-name">{message.author}</span>
                        )}
                      <div
                        className="message-interaction"
                        onPointerEnter={fitMessageActions}
                        onFocus={fitMessageActions}
                      >
                        <div
                          className="bubble"
                          tabIndex={0}
                          aria-describedby={`sent-at-${messageKey}`}
                          onClick={(event) => event.currentTarget.focus()}
                        >
                          {message.text}
                        </div>
                        <div className="message-actions">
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
                              aria-label="Message reactions and actions"
                            >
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
                                  <SmilePlus size={18} aria-hidden="true" />
                                </PopoverButton>
                                <PopoverPanel
                                  anchor="top start"
                                  className="reaction-picker"
                                  role="dialog"
                                  aria-label="Choose a reaction"
                                >
                                  {({ close }) => (
                                    <>
                                      {emojiOptions.map(([emoji, name]) => (
                                        <button
                                          key={name}
                                          type="button"
                                          aria-label={`React with ${name}`}
                                          aria-pressed={messageReactions.includes(
                                            emoji,
                                          )}
                                          onClick={() => {
                                            toggleReaction(messageKey, emoji);
                                            close();
                                          }}
                                        >
                                          {emoji}
                                        </button>
                                      ))}
                                    </>
                                  )}
                                </PopoverPanel>
                              </Popover>
                              <Menu>
                                <MenuButton
                                  className="message-menu-button"
                                  aria-label={`Actions for ${personName}`}
                                >
                                  <MoreHorizontal
                                    size={18}
                                    aria-hidden="true"
                                  />
                                </MenuButton>
                                <MenuItems
                                  anchor="bottom end"
                                  className="message-menu"
                                >
                                  <MenuItem>
                                    <button
                                      type="button"
                                      onClick={() => setProfileName(personName)}
                                    >
                                      View profile
                                    </button>
                                  </MenuItem>
                                  {!blocked && (
                                    <MenuItem>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setFavorites((current) =>
                                            favorite
                                              ? current.filter(
                                                  (name) => name !== personName,
                                                )
                                              : [...current, personName],
                                          )
                                        }
                                      >
                                        {favorite
                                          ? "Remove favorite"
                                          : "Add favorite"}
                                      </button>
                                    </MenuItem>
                                  )}
                                  <MenuItem>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setBlockedPeople((current) =>
                                          blocked
                                            ? current.filter(
                                                (name) => name !== personName,
                                              )
                                            : [...current, personName],
                                        );
                                        if (!blocked)
                                          setFavorites((current) =>
                                            current.filter(
                                              (name) => name !== personName,
                                            ),
                                          );
                                      }}
                                    >
                                      {blocked ? "Unblock" : "Block"}
                                    </button>
                                  </MenuItem>
                                </MenuItems>
                              </Menu>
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
                              aria-label={`Remove ${emoji} reaction`}
                              onClick={() => toggleReaction(messageKey, emoji)}
                            >
                              {emoji}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </ScrollArea>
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
              placeholder="Write a message..."
              autoComplete="off"
            />
            <button
              type="submit"
              className="send-button"
              disabled={!(drafts[selectedId] ?? "").trim()}
              aria-label="Send message"
            >
              <Send size={20} />
            </button>
          </form>
        </section>
      </main>
      <Dialog
        open={profileName !== null}
        onClose={() => setProfileName(null)}
        className="profile-dialog"
      >
        <DialogBackdrop className="profile-backdrop" />
        <DialogPanel className="profile-panel">
          {profileName && (
            <img
              className="profile-picture"
              src={personAvatar(profileName)}
              alt=""
            />
          )}
          <DialogTitle>{profileName}</DialogTitle>
          <p>Prototype profile · Nothing is connected</p>
          <button type="button" onClick={() => setProfileName(null)}>
            Close
          </button>
        </DialogPanel>
      </Dialog>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
