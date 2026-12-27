import { act, fireEvent, screen, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";

import { joinRoom, setup } from "./app";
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
  await screen.findByRole("log", { name: "General" });
  present(result.server, others);
  return result;
}

export const people = () => {
  fireEvent.click(screen.getByRole("button", { name: "All" }));
  return within(screen.getByRole("list", { name: "People" }));
};
export const threads = () => {
  fireEvent.click(
    within(screen.getByRole("toolbar", { name: "Filter chats" })).getByRole(
      "button",
      { name: "People" },
    ),
  );
  return within(screen.getByRole("list", { name: "People" }));
};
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
        ? "Disable notifications"
        : action === `Turn on notifications from ${name}`
          ? "Enable notifications"
          : action;
  await user.click(await screen.findByRole("menuitem", { name: label }));
}
export const receive = (server: Server, message: unknown) =>
  act(() => server.latest.serverEmit("dm:new", message));
export const pane = (name: string) =>
  screen.queryByRole("log", { name: `Private chat with ${name}` });
export const log = (name: string) =>
  within(screen.getByRole("log", { name: `Private chat with ${name}` }));
