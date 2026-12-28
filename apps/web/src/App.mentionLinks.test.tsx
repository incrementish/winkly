import { act, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { joinRoom, message, setup, stubRooms } from "./test/app";
import { makeFakeServer } from "./test/fakeSocket";

beforeEach(() => {
  stubRooms();
});

describe("names mentioned in messages", () => {
  const BOB = { guestId: "guest-bob", nickname: "Bob", avatar: "male" };
  const CAROL = {
    guestId: "guest-carol",
    nickname: "Carol",
    avatar: "female",
    age: 31,
  };

  async function enter() {
    const result = setup(makeFakeServer({ others: [BOB, CAROL] }));
    await joinRoom(result.user);
    await screen.findByRole("log", { name: "General" });

    return result;
  }

  const said = (
    server: ReturnType<typeof makeFakeServer>,
    text: string,
    from: { guestId: string; nickname: string } = BOB,
  ) =>
    act(() =>
      server.latest.serverEmit(
        "message:new",
        message({ text, guestId: from.guestId, nickname: from.nickname }),
      ),
    );
  const log = () => within(screen.getByRole("log", { name: "General" }));
  const mentions = () =>
    Array.from(document.querySelectorAll<HTMLElement>("[data-mention]"));

  it("sets apart the name of somebody in the room, and shows it without the @", async () => {
    const { server } = await enter();

    said(server, "hi @Carol, hello");

    expect(mentions().map((mention) => mention.textContent)).toEqual(["Carol"]);
    expect(log().getByText(/hello/)).toHaveTextContent("hi Carol, hello");
  });

  it("leaves other @ alone: not in the room, in the middle of a word, or not a name", async () => {
    const { server } = await enter();

    said(server, "hi @Zed, mail carol@Carol.dk and @ nobody");

    expect(mentions()).toEqual([]);
  });

  it("is the same in what the guest wrote", async () => {
    const { server } = await enter();

    said(server, "@Bob", { guestId: "guest-me", nickname: "Alice" });

    expect(mentions().map((mention) => mention.textContent)).toEqual(["Bob"]);
  });

  it("keeps a legacy mention when somebody leaves the room", async () => {
    const { server } = await enter();
    said(server, "@Carol");
    expect(mentions()).toHaveLength(1);

    act(() =>
      server.latest.serverEmit("room:presence", {
        roomSlug: "general",
        members: [{ guestId: "guest-me", nickname: "Alice" }, BOB],
      }),
    );

    expect(mentions().map((mention) => mention.textContent)).toEqual(["Carol"]);
  });

  it("uses the captured identity even when a different person has the same name", async () => {
    const { server } = await enter();
    act(() => {
      server.latest.serverEmit("room:presence", {
        roomSlug: "general",
        members: [
          { guestId: "guest-me", nickname: "Alice" },
          BOB,
          {
            ...CAROL,
            guestId: "different-carol",
          },
        ],
      });
      server.latest.serverEmit("message:new", {
        ...message({
          text: "@Carol",
          guestId: BOB.guestId,
          nickname: BOB.nickname,
        }),
        mentions: [{ ...CAROL, role: "guest" }],
      });
    });
    expect(mentions()).toHaveLength(1);
    expect(mentions()[0]).toHaveTextContent("Carol");
  });

  it("shows a captured mention from history when the person is already gone", async () => {
    const server = makeFakeServer({ others: [BOB] });
    server.acks["room:join"] = () => ({
      ok: true,
      history: [
        {
          ...message({
            text: "@Carol",
            guestId: BOB.guestId,
            nickname: BOB.nickname,
          }),
          mentions: [{ ...CAROL, role: "guest" }],
        },
      ],
    });
    const { user } = setup(server);
    await joinRoom(user);
    await screen.findByRole("log", { name: "General" });
    expect(mentions().map((mention) => mention.textContent)).toEqual(["Carol"]);
  });

  it("does not resolve an explicitly uncaptured mention using later presence", async () => {
    const { server } = await enter();
    act(() =>
      server.latest.serverEmit("message:new", {
        ...message({
          text: "@Carol",
          guestId: BOB.guestId,
          nickname: BOB.nickname,
        }),
        mentions: [],
      }),
    );
    expect(mentions()).toEqual([]);
    expect(log().getByText("@Carol")).toBeInTheDocument();
  });

  it("opens the profile of the person when clicked", async () => {
    const { user, server } = await enter();
    said(server, "hi @Carol");

    await user.click(within(mentions()[0]).getByRole("button"));

    expect(
      await screen.findByRole("dialog", { name: "Profile: Carol" }),
    ).toBeInTheDocument();
  });

  it("is not a stop for the Tab key, which the messages have their own way of", async () => {
    const { server } = await enter();
    said(server, "hi @Carol");

    expect(within(mentions()[0]).getByRole("button")).toHaveAttribute(
      "tabindex",
      "-1",
    );
  });
});
