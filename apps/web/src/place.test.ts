import { describe, expect, it } from "vitest";
import { roomPath, slugFromPath } from "./place";

describe("room addresses", () => {
  it("uses a separate testing-room address while accepting the old link", () => {
    expect(roomPath("admin-lab")).toBe("/rooms/admin/testing-room");
    expect(slugFromPath("/rooms/admin/testing-room")).toBe("admin-lab");
    expect(slugFromPath("/rooms/admin-lab")).toBe("admin-lab");
  });

  it("does not reserve a public room's testing-room slug", () => {
    expect(roomPath("testing-room")).toBe("/rooms/testing-room");
    expect(slugFromPath("/rooms/testing-room")).toBe("testing-room");
  });
});
