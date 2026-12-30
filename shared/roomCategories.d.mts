export const ROOM_CATEGORIES: readonly [
  "casual",
  "dating",
  "naughty",
  "men",
  "women",
  "trans",
];
export type RoomCategory = (typeof ROOM_CATEGORIES)[number];
export const ROOM_CATEGORY_LABELS: Record<RoomCategory, string>;
export function sortCategoryRooms<
  T extends {
    name: string;
    isRegion?: boolean | null;
    displayOrder?: number | null;
  },
>(rooms: T[], language: string): T[];
