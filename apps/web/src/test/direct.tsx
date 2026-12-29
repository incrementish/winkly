import { act, fireEvent, screen, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";

import { joinRoom, setup } from "./app";
import { chat, sidebar } from "./elements";
import type { makeFakeServer } from "./fakeSocket";

export const ME = "guest-me";
export const bob = {
  guestId: "guest-bob",
  nickname: "Bob",
  role: "guest",
  avatar: "male",
};
export const carol = {
  guestId: "guest-carol",
  nickname: "Carol",
  role: "guest",
  avatar: "female",
};
export const ada = {
  guestId: "guest-mod",
  nickname: "Ada Mod",
  role: "moderator",
  avatar: "other",
};

export const dm = (overrides: Record<string, unknown> = {}) => ({
  id: crypto.randomUUID(),
  fromGuestId: bob.guestId,
  fromNickname: "Bob",
  fromRole: "guest",
  fromAvatar: "male",
  toGuestId: ME,
  toNickname: "Alice",
  toAvatar: "other",
  text: "hi Alice",
  sentAt: new Date().toISOString(),
  ...overrides,
});

export const fromMe = (to: typeof bob, text = "hi back") =>
  dm({
    fromGuestId: ME,
    fromNickname: "Alice",
    fromRole: "guest",
    fromAvatar: "other",
    toGuestId: to.guestId,
    toNickname: to.nickname,
    toAvatar: to.avatar,
    text,
  });

export type Server = ReturnType<typeof makeFakeServer>;

export function present(server: Server, others: (typeof bob)[]) {
  act(() => {
    server.latest.serverEmit("room:presence", {
      roomSlug: "general",
      members: [{ guestId: ME, nickname: "Alice", role: "guest" }, ...others],
    });
    server.latest.serverEmit("dm:presence", {
      guestIds: [
        ...new Set([
          bob.guestId,
          carol.guestId,
          ada.guestId,
          ...others.map((member) => member.guestId),
        ]),
      ],
      members: others,
    });
  });
}

export async function enter(others = [bob, carol, ada]) {
  const result = setup();
  await joinRoom(result.user);
  await screen.findByRole(...chat.log("General"));
  present(result.server, others);
  return result;
}

export const people = () => {
  const show = screen.queryByRole("button", { name: "Show room members" });
  if (show) fireEvent.click(show);
  return within(
    within(
      screen.getByRole("complementary", { name: "People in this room" }),
    ).getByRole(...sidebar.people()),
  );
};
export const threads = () => {
  const hide = screen.queryByRole("button", { name: "Hide room members" });
  if (hide) fireEvent.click(hide);
  fireEvent.click(
    within(screen.getByRole("toolbar", { name: "Filter chats" })).getByRole(
      "button",
      { name: "People" },
    ),
  );
  return within(screen.getByRole(...sidebar.people()));
};
export async function returnToRoom(user: UserEvent) {
  await user.click(
    within(screen.getByRole("toolbar", { name: "Filter chats" })).getByRole(
      "button",
      { name: "All" },
    ),
  );
  const room = screen.queryByRole("button", {
    name: /^(Current chat)?Casual · General/,
  });
  const back = screen.queryByRole("button", { name: "Back to room" });
  if (room) {
    await user.click(room);
  } else if (back) {
    await user.click(back);
  } else {
    await user.click(screen.getByRole("link", { name: "Winkly home" }));
    await user.click(
      await screen.findByRole("button", { name: /^Open General/ }),
    );
  }
}
export async function threadAction(
  user: UserEvent,
  name: string,
  action: string,
) {
  await user.click(
    threads().getByRole("button", { name: `Actions for ${name}` }),
  );
  const label =
    action === `Block ${name}`
      ? "Block"
      : action === `Stop notifications from ${name}`
        ? "Turn off notifications"
        : action === `Turn on notifications from ${name}`
          ? "Turn on notifications"
          : action === "Remove from list"
            ? "Remove"
            : action;
  await user.click(await screen.findByRole("menuitem", { name: label }));
}
export const receive = (server: Server, message: unknown) =>
  act(() => server.latest.serverEmit("dm:new", message));
export const pane = (name: string) =>
  screen.queryByRole("log", { name: `Private chat with ${name}` });
export const log = (name: string) =>
  within(screen.getByRole("log", { name: `Private chat with ${name}` }));
