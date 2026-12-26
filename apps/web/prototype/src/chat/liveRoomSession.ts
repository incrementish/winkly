const KEY = "winkly-live-rooms";
const MAX_ROOMS = 5;

export type SavedLiveRooms = {
  guestId: string;
  rooms: string[];
  active: string | null;
};

export function loadLiveRooms(guestId: string): SavedLiveRooms | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const value: unknown = JSON.parse(raw);
    if (
      typeof value !== "object" ||
      value === null ||
      !("guestId" in value) ||
      value.guestId !== guestId ||
      !("rooms" in value) ||
      !Array.isArray(value.rooms) ||
      value.rooms.length > MAX_ROOMS ||
      !value.rooms.every((slug: unknown) => typeof slug === "string" && slug) ||
      new Set(value.rooms).size !== value.rooms.length ||
      !("active" in value) ||
      (value.active !== null &&
        (typeof value.active !== "string" ||
          !value.rooms.includes(value.active)))
    ) {
      console.error("Unable to restore saved live rooms: invalid session.");
      return null;
    }
    return {
      guestId,
      rooms: value.rooms,
      active: value.active,
    };
  } catch (error) {
    console.error("Unable to restore saved live rooms.", error);
    return null;
  }
}

export function saveLiveRooms(value: SavedLiveRooms): void {
  try {
    if (value.rooms.length) sessionStorage.setItem(KEY, JSON.stringify(value));
    else sessionStorage.removeItem(KEY);
  } catch (error) {
    console.error("Unable to save live rooms for reload.", error);
  }
}

export function clearLiveRooms(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch (error) {
    console.error("Unable to clear saved live rooms.", error);
  }
}
