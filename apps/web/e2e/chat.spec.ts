import {
  expect,
  test,
  type Browser,
  type BrowserContext,
  type Locator,
  type Page,
} from "@playwright/test";

import { waitForConnectionState, waitForRooms } from "./chatServer";
import { E2E } from "./constants";
import { PayloadApi } from "./payload";
import { showPeople } from "./people";

const RUN = crypto.randomUUID().slice(0, 8);
const LOUNGE = {
  name: `E2E Lounge ${RUN}`,
  slug: `${E2E.slugPrefix}lounge-${RUN}`,
  maxMembers: 5,
};
const TINY = {
  name: `E2E Tiny ${RUN}`,
  slug: `${E2E.slugPrefix}tiny-${RUN}`,
  maxMembers: 1,
};
const payload = new PayloadApi();
const roomIds: number[] = [];
const guestContexts: BrowserContext[] = [];

test.beforeAll(async () => {
  await payload.login();
  for (const room of [LOUNGE, TINY]) {
    roomIds.push(
      await payload.createRoom(room.name, room.slug, room.maxMembers),
    );
  }
  await waitForRooms([LOUNGE.slug, TINY.slug]);
});

test.afterAll(async () => {
  for (const id of roomIds) await payload.remove("public-rooms", id);
});

test.afterEach(async () => {
  await Promise.all(guestContexts.splice(0).map((context) => context.close()));
});

async function newGuest(browser: Browser): Promise<Page> {
  const context = await browser.newContext({
    locale: "en-US",
    extraHTTPHeaders: {
      "X-Forwarded-For": `10.${crypto.getRandomValues(new Uint8Array(3)).join(".")}`,
    },
  });
  guestContexts.push(context);
  return context.newPage();
}

async function enterRoom(page: Page, room: string, nickname: string) {
  await page.goto("/");
  await page.getByRole("button", { name: `Join ${room}` }).click();
  await page.getByRole("textbox", { name: "Nickname" }).fill(nickname);
  await page.getByRole("checkbox", { name: /18 or older/ }).check();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(
    page.getByRole("log", { name: room, exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
}

async function fillMessage(box: Locator, text: string) {
  await box.fill("");
  const lines = text.split("\n");
  for (const [index, line] of lines.entries()) {
    if (index > 0) await box.press("Shift+Enter");
    if (line) await box.page().keyboard.insertText(line);
  }
  await expect
    .poll(() =>
      box.evaluate((element) => {
        const content = element.cloneNode(true) as HTMLElement;
        content
          .querySelectorAll("br.ProseMirror-trailingBreak")
          .forEach((br) => br.remove());
        content.querySelectorAll("br").forEach((br) => br.replaceWith("\n"));
        return content.textContent;
      }),
    )
    .toBe(text);
}

async function send(page: Page, text: string, recipient?: string) {
  const box = page.getByRole("textbox", { name: "Message", exact: true });
  const composer = recipient
    ? box.or(
        page.getByRole("textbox", {
          name: `Message to ${recipient}`,
          exact: true,
        }),
      )
    : box;
  await fillMessage(composer, text);
  await page.getByRole("button", { name: "Send", exact: true }).click();
}

async function leaveRoom(page: Page) {
  await page
    .locator("header[data-room-theme]")
    .getByRole("button", { name: /^(Room actions|Actions for )/ })
    .click();
  await page.getByRole("menuitem", { name: "Leave room", exact: true }).click();
  await expect(
    page.getByRole("region", { name: "Explore rooms" }),
  ).toBeVisible();
}

function trackPollingConnection(page: Page) {
  let url: string | undefined;
  page.on("request", (request) => {
    const requestUrl = new URL(request.url());
    if (
      request.method() === "POST" &&
      requestUrl.pathname === "/socket.io/" &&
      requestUrl.searchParams.get("transport") === "polling" &&
      requestUrl.searchParams.has("sid") &&
      (request.postData() ?? "")
        .split(String.fromCharCode(30))
        .some((packet) => packet === "40" || packet.startsWith("40{"))
    )
      url = request.url();
  });
  return async () => {
    if (!url) throw new Error("No polling session to disconnect");
    const response = await page.request.post(url, {
      data: "1",
      headers: { "content-type": "text/plain;charset=UTF-8" },
    });
    expect(response.ok()).toBe(true);
  };
}

async function reportMessage(page: Page, message: Locator, reason: string) {
  const messageId = await message.getAttribute("data-message-id");
  expect(messageId).toBeTruthy();
  await message.press("Shift+F10");
  const dialog = page.getByRole("dialog", { name: /^Report about / });
  await dialog.getByRole("radio", { name: reason }).check();
  await dialog
    .getByRole("button", { name: "Report and block", exact: true })
    .click();
  await expect(dialog).toHaveCount(0);
  return messageId!;
}

test(
  "guests exchange public messages and HTML is rendered as text",
  { tag: "@smoke" },
  async ({ browser }) => {
    const errors: string[] = [];
    const alice = await newGuest(browser);
    const bob = await newGuest(browser);
    for (const page of [alice, bob]) {
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("console", (message) => {
        if (message.type() === "error") errors.push(message.text());
      });
    }

    await enterRoom(alice, LOUNGE.name, "Alice");
    await enterRoom(bob, LOUNGE.name, "Bob");
    const markup = `<img src=x onerror="document.title='pwned'">`;
    await send(bob, markup);
    const escaped = alice
      .getByRole("log", { name: LOUNGE.name, exact: true })
      .locator("[data-message-id]")
      .last();
    await expect(escaped).toContainText(markup);
    await expect(escaped.locator("img")).toHaveCount(0);
    await expect(alice).not.toHaveTitle(/pwned/);

    const reply = `Hello Bob ${RUN}`;
    await send(alice, reply);
    await expect(
      bob
        .getByRole("log", { name: LOUNGE.name, exact: true })
        .locator("[data-message-id]")
        .last(),
    ).toContainText(reply);
    expect(errors).toEqual([]);
  },
);

test("reconnecting restores the room and delivers messages", async ({
  browser,
}) => {
  const room = {
    name: `E2E Recovery ${RUN}`,
    slug: `${E2E.slugPrefix}recovery-${RUN}`,
  };
  const id = await payload.createRoom(room.name, room.slug, 5);
  roomIds.push(id);
  await waitForRooms([room.slug]);
  const alice = await newGuest(browser);
  const bob = await newGuest(browser);
  const disconnect = trackPollingConnection(alice);
  const reconnecting = alice
    .getByRole("status")
    .filter({ hasText: "Connection lost. Reconnecting…" });
  await enterRoom(alice, room.name, "Alice");
  await enterRoom(bob, room.name, "Bob");

  const before = `before disconnect ${RUN}`;
  await send(bob, before);
  await expect(
    alice
      .getByRole("log", { name: room.name })
      .locator("[data-message-id]")
      .last(),
  ).toContainText(before);
  await disconnect();
  await expect(reconnecting).toHaveText("Connection lost. Reconnecting…");
  await expect(reconnecting).toHaveCount(0);
  const aliceLog = alice.getByRole("log", { name: room.name, exact: true });
  await expect(aliceLog).toBeVisible();
  const missed = `sent while away ${RUN}`;
  await send(bob, missed);
  await expect(aliceLog.getByText(missed, { exact: true })).toBeVisible({
    timeout: 15_000,
  });
  const after = `welcome back ${RUN}`;
  await send(alice, after);
  await expect(
    bob
      .getByRole("log", { name: room.name })
      .locator("[data-message-id]")
      .last(),
  ).toContainText(after);
});

test(
  "a guest reloads into the same room with their identity and message history",
  { tag: "@smoke" },
  async ({ browser }) => {
    const alice = await newGuest(browser);
    await enterRoom(alice, LOUNGE.name, "Alice");
    await expect(alice).toHaveURL(new RegExp(`/rooms/${LOUNGE.slug}$`));
    const words = `my message before reload ${RUN}`;
    await send(alice, words);
    const log = alice.getByRole("log", { name: LOUNGE.name, exact: true });
    const ownMessage = log.locator("[data-message-id]").last();
    await expect(ownMessage).toContainText(words);
    await expect(ownMessage.locator("xpath=ancestor::li[1]")).toHaveAttribute(
      "data-side",
      "right",
    );

    await alice.reload();
    await expect(
      alice.getByRole("button", { name: "Account menu: Alice" }),
    ).toBeVisible();
    await expect(
      alice
        .getByRole("log", { name: LOUNGE.name, exact: true })
        .locator("[data-message-id]")
        .last(),
    ).toContainText(words);

    const fresh = await newGuest(browser);
    await fresh.goto(`/rooms/${LOUNGE.slug}`);
    await expect(
      fresh.getByRole("textbox", { name: "Nickname" }),
    ).toBeVisible();
  },
);

test("a full room queues guests in order and admits them automatically", async ({
  browser,
}) => {
  const alice = await newGuest(browser);
  const bob = await newGuest(browser);
  const carol = await newGuest(browser);
  await enterRoom(alice, TINY.name, "Alice");

  const joinFromLobby = async (page: Page, name: string) => {
    await page.goto("/");
    await page.getByRole("button", { name: `Join ${TINY.name}` }).click();
    await page.getByRole("textbox", { name: "Nickname" }).fill(name);
    await page.getByRole("checkbox", { name: /18 or older/ }).check();
    await page.getByRole("button", { name: "Continue", exact: true }).click();
  };
  await joinFromLobby(bob, "Bob");
  const bobQueue = bob.getByRole("dialog", { name: `Queue for ${TINY.name}` });
  await expect(bobQueue.getByRole("status")).toContainText("Position 1");
  await joinFromLobby(carol, "Carol");
  const carolQueue = carol.getByRole("dialog", {
    name: `Queue for ${TINY.name}`,
  });
  await expect(carolQueue.getByRole("status")).toContainText("Position 2");

  await leaveRoom(alice);
  await expect(bob.getByRole("log", { name: TINY.name })).toBeVisible();
  await expect(bobQueue).toHaveCount(0);
  await expect(carolQueue.getByRole("status")).toContainText("Position 1");
  await leaveRoom(bob);
  await expect(carol.getByRole("log", { name: TINY.name })).toBeVisible();
  await expect(carolQueue).toHaveCount(0);
});

test("a signed-in moderator authenticates and hides a reported message for everyone", async ({
  browser,
}) => {
  const unique = crypto.randomUUID().slice(0, 8);
  const name = `E2E Mod ${unique}`;
  const email = `${E2E.moderatorEmailPrefix}${unique}@chatter.test`;
  const password = crypto.randomUUID();
  const accountId = await payload.createModerator(email, password, name);
  const alice = await newGuest(browser);
  const bob = await newGuest(browser);
  const moderator = await newGuest(browser);
  const errors: string[] = [];
  for (const page of [alice, bob, moderator]) {
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (
        message.type() === "error" &&
        !message.text().includes("401 (Unauthorized)")
      )
        errors.push(message.text());
    });
  }

  try {
    await enterRoom(alice, LOUNGE.name, "Alice");
    await enterRoom(bob, LOUNGE.name, "Bob");
    await moderator.goto("/");
    await moderator
      .getByRole("button", { name: "Sign in", exact: true })
      .click();
    const login = moderator.getByRole("dialog", {
      name: "Sign in",
      exact: true,
    });
    await login.getByRole("textbox", { name: "Username or email" }).fill(email);
    await login.getByLabel("Password", { exact: true }).fill("incorrect");
    await login.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(login.getByRole("alert")).toHaveText(
      "Wrong username, email or password.",
    );
    await login.getByLabel("Password", { exact: true }).fill(password);
    await login.getByRole("button", { name: "Sign in", exact: true }).click();
    await moderator
      .getByRole("button", { name: `Join ${LOUNGE.name}` })
      .click();
    await expect(
      moderator.getByRole("button", { name: `Account menu: ${name}` }),
    ).toBeVisible();

    const words = `message requiring moderation ${unique}`;
    await send(alice, words);
    const modLog = moderator.getByRole("log", {
      name: LOUNGE.name,
      exact: true,
    });
    const message = modLog.locator("[data-message-id]").last();
    await expect(message).toContainText(words);
    const messageId = await reportMessage(
      moderator,
      message,
      "Harassment or hate",
    );
    for (const page of [alice, bob, moderator]) {
      const log = page.getByRole("log", { name: LOUNGE.name, exact: true });
      await expect(
        log.locator(`[data-message-id="${messageId}"]`),
      ).toContainText("Message hidden after being reported");
      await expect(
        log.locator(`[data-message-id="${messageId}"]`),
      ).not.toContainText(words);
    }
    await expect
      .poll(async () => (await payload.findReports(words)).length)
      .toBe(1);
    const [report] = await payload.findReports(words);
    expect(report).toMatchObject({ status: "hidden", reasons: ["harassment"] });
    await payload.remove("reports", report.id);
    expect(errors).toEqual([]);
  } finally {
    await payload.remove("admins", accountId);
  }
});

test("a banned guest cannot join until the ban is lifted", async ({ page }) => {
  const banIds = await payload.banLoopback();
  try {
    await waitForConnectionState("banned");
    await page.goto("/");
    await page.getByRole("button", { name: `Join ${LOUNGE.name}` }).click();
    await page.getByRole("textbox", { name: "Nickname" }).fill("Mallory");
    await page.getByRole("checkbox", { name: /18 or older/ }).check();
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await expect(page.getByRole("dialog").getByRole("alert")).toHaveText(
      "You are banned from this chat.",
    );
  } finally {
    await Promise.all(banIds.map((id) => payload.remove("bans", id)));
  }
  await waitForConnectionState("ok");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(
    page.getByRole("log", { name: LOUNGE.name, exact: true }),
  ).toBeVisible();
});

test(
  "private messages require consent and blocking ends delivery",
  { tag: "@smoke" },
  async ({ browser }) => {
    const room = {
      name: `E2E Private ${RUN}`,
      slug: `${E2E.slugPrefix}private-${RUN}`,
    };
    const id = await payload.createRoom(room.name, room.slug, 5);
    roomIds.push(id);
    await waitForRooms([room.slug]);
    const alice = await newGuest(browser);
    const bob = await newGuest(browser);
    await enterRoom(alice, room.name, "Alice");
    await enterRoom(bob, room.name, "Bob");

    const people = await showPeople(alice);
    await expect(
      people
        .getByRole("list", { name: "People", exact: true })
        .getByRole("button", { name: "Message Bob", exact: true }),
    ).toBeVisible();
    await people
      .getByRole("list", { name: "People", exact: true })
      .getByRole("button", { name: "Message Bob", exact: true })
      .click();
    await alice
      .getByRole("textbox", { name: "Your first message", exact: true })
      .fill("May I message you?");
    await alice
      .getByRole("button", { name: "Send message request", exact: true })
      .click();
    await expect(
      alice.getByRole("log", { name: "Private chat with Bob", exact: true }),
    ).toContainText("May I message you?");
    await expect(
      alice.getByRole("textbox", { name: "Your first message", exact: true }),
    ).toHaveCount(0);
    const bobPeople = await showPeople(bob);
    await bobPeople
      .getByRole("list", { name: "People", exact: true })
      .getByRole("button", { name: "Message Alice", exact: true })
      .click();
    const bobConversation = bob.getByRole("log", {
      name: "Private chat with Alice",
      exact: true,
    });
    await expect(
      bobConversation.getByText("May I message you?", { exact: true }),
    ).toBeVisible();
    await bob.getByRole("button", { name: "Accept", exact: true }).click();
    await send(alice, "psst, Bob", "Bob");
    await expect(
      alice.getByRole("log", { name: "Private chat with Bob", exact: true }),
    ).toContainText("psst, Bob");
    await expect(bobConversation).toContainText("psst, Bob");
    await alice
      .getByRole("button", { name: "Back to room", exact: true })
      .click();
    await expect(
      alice.getByRole("log", { name: room.name, exact: true }),
    ).not.toContainText("psst, Bob");

    await bob
      .locator(".chat-header-surface")
      .getByRole("button", { name: "Actions for Alice", exact: true })
      .last()
      .click();
    await bob.getByRole("menuitem", { name: "Block", exact: true }).click();
    await expect(bobConversation).toContainText("You have blocked Alice.");
    await alice
      .getByRole("button", { name: "Message Bob", exact: true })
      .click();
    await expect(
      alice
        .getByRole("log", { name: "Private chat with Bob", exact: true })
        .getByText("You have been blocked by Bob."),
    ).toBeVisible();
    await expect(
      alice.getByRole("textbox", { name: "Message", exact: true }),
    ).toHaveCount(0);
  },
);
