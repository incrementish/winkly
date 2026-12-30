import { describe, expect, it } from "vitest";

import type { Room } from "./api";
import {
  groupRooms,
  groupRoomsByCategory,
  roomTheme,
  roomVars,
  sortRooms,
} from "./roomThemes";

const room = (name: string, slug: string, id = 1): Room => ({
  id,
  name,
  slug,
  maxMembers: null,
});

const ROOMS = [
  room("Music", "music"),
  room("Gaming", "gaming"),
  room("Tech Talk", "tech-talk"),
  room("Random", "random"),
  room("General", "general"),
  room("Dating", "dating"),
];

describe("sortRooms", () => {
  it("puts the rooms about something first, the open ones last, and sorts each group by name", () => {
    expect(sortRooms(ROOMS, "en").map((r) => r.name)).toEqual([
      "Dating",
      "Gaming",
      "Music",
      "Tech Talk",
      "General",
      "Random",
    ]);
  });

  it("lists a room without a theme among the topics", () => {
    const sorted = sortRooms([...ROOMS, room("Lounge", "lounge")], "en");

    expect(sorted.map((r) => r.name)).toEqual([
      "Dating",
      "Gaming",
      "Lounge",
      "Music",
      "Tech Talk",
      "General",
      "Random",
    ]);
  });

  it("does not change the list it is given", () => {
    const before = ROOMS.map((r) => r.name);
    sortRooms(ROOMS, "en");

    expect(ROOMS.map((r) => r.name)).toEqual(before);
  });

  it("puts the test lab before all of them", () => {
    expect(
      sortRooms([...ROOMS, room("Test lab", "admin-lab")], "en")[0]?.name,
    ).toBe("Test lab");
  });
});

describe("groupRooms", () => {
  it("splits the rooms in their groups", () => {
    expect(
      groupRooms(ROOMS, "en").map((g) => [g.group, g.rooms.length]),
    ).toEqual([
      ["topics", 4],
      ["open", 2],
    ]);
  });

  describe("groupRoomsByCategory", () => {
    it("uses category positions from the server and keeps old-server ordering", () => {
      const rooms: Room[] = [
        { ...room("Casual", "casual"), category: "casual", categoryOrder: 3 },
        { ...room("Women", "women"), category: "women", categoryOrder: 1 },
        { ...room("Dating", "dating"), category: "dating", categoryOrder: 2 },
      ];
      expect(
        groupRoomsByCategory(rooms, "en").map((group) => group.category),
      ).toEqual(["women", "dating", "casual"]);
      expect(
        groupRoomsByCategory(
          rooms.map(({ categoryOrder: _, ...rest }) => rest),
          "en",
        ).map((group) => group.category),
      ).toEqual(["casual", "dating", "women"]);
    });

    it("orders regular and location rooms independently using CMS order, then name", () => {
      const rooms: Room[] = [
        {
          ...room("Bornholm", "men-bornholm"),
          category: "men",
          isRegion: true,
          displayOrder: 4,
        },
        { ...room("18–25", "men-18-25"), category: "men", displayOrder: 2 },
        {
          ...room("Fyn", "men-fyn"),
          category: "men",
          isRegion: true,
          displayOrder: 2,
        },
        {
          ...room("All ages", "men-all-ages"),
          category: "men",
          displayOrder: 1,
        },
        {
          ...room("Sjælland", "men-sjaelland"),
          category: "men",
          isRegion: true,
          displayOrder: 1,
        },
        {
          ...room("Jylland", "men-jylland"),
          category: "men",
          isRegion: true,
          displayOrder: 3,
        },
        { ...room("Unordered", "men-unordered"), category: "men" },
      ];
      expect(
        groupRoomsByCategory(rooms, "en")[0].rooms.map((r) => r.name),
      ).toEqual([
        "All ages",
        "18–25",
        "Unordered",
        "Sjælland",
        "Fyn",
        "Jylland",
        "Bornholm",
      ]);
    });
  });

  it("leaves out a group without rooms", () => {
    expect(
      groupRooms([room("Music", "music")], "en").map((g) => g.group),
    ).toEqual(["topics"]);
  });
});

describe("roomTheme", () => {
  it("gives dating, music, gaming and tech talk a colour each", () => {
    const accents = ["dating", "music", "gaming", "tech-talk"].map(
      (slug) => roomTheme(slug).accent,
    );

    expect(new Set(accents).size).toBe(4);
  });

  it("gives every known room an icon of its own", () => {
    const slugs = [
      "general",
      "random",
      "dating",
      "music",
      "gaming",
      "tech-talk",
    ];

    expect(new Set(slugs.map((slug) => roomTheme(slug).icon)).size).toBe(6);
  });

  it("keeps general and random as the page's greys", () => {
    expect(roomTheme("general").tint).toBe(roomTheme("random").tint);
    expect(roomTheme("general").tint).toBe("var(--color-neutral-950)");
  });

  it("has no variables outside a room", () => {
    expect(roomVars(undefined)).toBeUndefined();
    expect(roomVars("music")).toMatchObject({ "--room-accent": "#e879f9" });
  });
});
