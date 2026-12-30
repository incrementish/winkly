import {
  Cpu,
  Dices,
  FlaskConical,
  Gamepad2,
  Hash,
  Heart,
  MessageCircle,
  Music,
  type LucideIcon,
} from "lucide-react";
import type { CSSProperties } from "react";

import {
  ROOM_CATEGORIES,
  sortCategoryRooms,
  type RoomCategory,
} from "../../../shared/roomCategories.mjs";
import type { Room } from "./api";

// The rooms are in groups: the ones only an admin can enter (listed first), the ones about something, and the ones that are
// open to anything.
export type RoomGroup = "admin" | "open" | "topics";

export interface RoomTheme {
  group: RoomGroup;
  icon: LucideIcon;
  testing?: boolean;
  // The colours of the room, dark enough for the page's text to be read on them: the header's background, the border
  // round it and round the room's card, the card's background, and the lighter colour of the icon.
  tint: string;
  border: string;
  card: string;
  accent: string;
}

// Rooms without a colour of their own have the page's greys.
const PLAIN = {
  tint: "var(--color-neutral-950)",
  border: "var(--color-neutral-800)",
  card: "var(--color-neutral-900)",
  accent: "var(--color-neutral-300)",
};

// The look of the rooms only an admin can enter.
const ADMIN = {
  tint: "#2e2410",
  border: "#6b5420",
  card: "#261d0c",
  accent: "#fbbf24",
};

// By the room's address, which is what stays the same when its name is changed. A room made later has the plain look until
// it is given one here.
const THEMES: Record<string, RoomTheme> = {
  general: { group: "open", icon: MessageCircle, ...PLAIN },
  random: { group: "open", icon: Dices, ...PLAIN },
  dating: {
    group: "topics",
    icon: Heart,
    tint: "#2e1420",
    border: "#6b2a47",
    card: "#260f19",
    accent: "#fb7185",
  },
  music: {
    group: "topics",
    icon: Music,
    tint: "#2b1531",
    border: "#5e2a6b",
    card: "#241229",
    accent: "#e879f9",
  },
  gaming: {
    group: "topics",
    icon: Gamepad2,
    tint: "#10291f",
    border: "#1f5a43",
    card: "#0f221a",
    accent: "#34d399",
  },
  "tech-talk": {
    group: "topics",
    icon: Cpu,
    tint: "#0f2433",
    border: "#1f4f73",
    card: "#0e1e2b",
    accent: "#38bdf8",
  },
  // The rooms only an admin can enter, for testing.
  "admin-lab": { group: "admin", icon: FlaskConical, testing: true, ...ADMIN },
};

const OTHER: RoomTheme = { group: "topics", icon: Hash, ...PLAIN };

export const roomTheme = (slug: string): RoomTheme => THEMES[slug] ?? OTHER;
export const isTestingRoom = (slug: string): boolean =>
  roomTheme(slug).testing === true;

// The theme as the variables that the classes of the components read (`bg-(--room-tint)` and so on).
export function roomVars(slug: string | undefined): CSSProperties | undefined {
  if (slug === undefined) return undefined;

  const theme = roomTheme(slug);

  return {
    "--room-tint": theme.tint,
    "--room-border": theme.border,
    "--room-card": theme.card,
    "--room-accent": theme.accent,
  } as CSSProperties;
}

const GROUPS: RoomGroup[] = ["admin", "topics", "open"];

// The rooms in the order they are listed in: the ones about something first, the open ones last, and in each group by
// name.
export function sortRooms(rooms: Room[], language: string): Room[] {
  const collator = new Intl.Collator(language);

  return [...rooms].sort(
    (a, b) =>
      GROUPS.indexOf(roomTheme(a.slug).group) -
        GROUPS.indexOf(roomTheme(b.slug).group) ||
      collator.compare(a.name, b.name),
  );
}

// The same, in its groups.
export function groupRooms(
  rooms: Room[],
  language: string,
): { group: RoomGroup; rooms: Room[] }[] {
  const sorted = sortRooms(rooms, language);

  return GROUPS.map((group) => ({
    group,
    rooms: sorted.filter((room) => roomTheme(room.slug).group === group),
  })).filter((entry) => entry.rooms.length > 0);
}

export function groupRoomsByCategory(
  rooms: Room[],
  language: string,
): { category: RoomCategory | "admin" | "other"; rooms: Room[] }[] {
  const sorted = sortCategoryRooms(rooms, language);
  const ranks = new Map(
    ROOM_CATEGORIES.map((category, index) => [category, index + 1]),
  );
  for (const room of rooms) {
    const category = room.category ?? "casual";
    if (ROOM_CATEGORIES.includes(category) && room.categoryOrder != null)
      ranks.set(category, room.categoryOrder);
  }
  const categories = [...ROOM_CATEGORIES].sort(
    (a, b) => (ranks.get(a) ?? 0) - (ranks.get(b) ?? 0),
  );
  return (["admin", ...categories, "other"] as const)
    .map((category) => ({
      category,
      rooms: sorted.filter((room) =>
        category === "admin"
          ? roomTheme(room.slug).group === "admin"
          : roomTheme(room.slug).group !== "admin" &&
            (category === "other"
              ? room.category != null &&
                !ROOM_CATEGORIES.includes(room.category)
              : (room.category ?? "casual") === category),
      ),
    }))
    .filter((entry) => entry.rooms.length > 0);
}
