import { describe, expect, it } from "vitest";

import { formatClock, formatDateTime } from "./clock";

const AT = "2026-10-10T13:05:09.000Z";

describe("local time formatting", () => {
  it("uses the local date and 24-hour time without seconds by default", () => {
    const expected = new Intl.DateTimeFormat("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).format(new Date(AT));
    expect(formatDateTime(AT, "en-US")).toBe(expected);
    expect(formatClock(AT, "en-US")).not.toMatch(/[AP]M|:09/);
  });

  it("uses AM/PM only when enabled", () => {
    expect(formatDateTime(AT, "en-US", true)).toMatch(/[AP]M/);
    expect(formatClock(AT, "en-US", true)).toMatch(/[AP]M/);
    expect(formatDateTime(AT, "en-US")).not.toMatch(/[AP]M/);
  });
});
