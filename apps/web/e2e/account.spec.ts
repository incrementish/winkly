import {
  expect,
  test,
  type Browser,
  type BrowserContext,
  type APIRequestContext,
  type Page,
} from "@playwright/test";

import { accountOf, KEY, type Account } from "../src/account";
import type { AccountSession } from "../src/api";
import { waitForRooms } from "./chatServer";
import { CHAT_SERVER_URL, E2E, WEB_URL } from "./constants";
import { PayloadApi } from "./payload";
import { editProfile as openProfileEditor } from "./people";

const RUN = Date.now().toString(36);
const ROOM = {
  name: `E2E Accounts ${RUN}`,
  slug: `${E2E.slugPrefix}accounts-${RUN}`,
  maxMembers: 10,
};
const payload = new PayloadApi();
let roomId = 0;

// Each of these goes through a sign-in, a form and several browsers.
test.setTimeout(60_000);

// Names and provider users that are only these tests': unique for each run, and swept (see payload.ts) if a run is cut
// short. The username has no spaces and starts with what the sweep looks for; the display name is what the chat shows.
const displayName = (who: string) => `E2EAcc ${who} ${RUN}`;
const username = (who: string) => `E2EAcc${who}${RUN}`;
const providerUser = (who: string) => `e2eacc-${who}-${RUN}`;

test.beforeAll(async () => {
  await payload.login();
  roomId = await payload.createRoom(ROOM.name, ROOM.slug, ROOM.maxMembers);
  await waitForRooms([ROOM.slug]);
});

test.afterAll(async () => {
  await payload.remove("public-rooms", roomId);
  await payload.removeRunUsers(RUN);
});

const contexts: BrowserContext[] = [];

test.afterEach(async () => {
  await Promise.all(contexts.splice(0).map((context) => context.close()));
});

async function newPage(browser: Browser, account?: Account): Promise<Page> {
  const context = await browser.newContext({
    locale: "en-US",
    extraHTTPHeaders: {
      "X-Forwarded-For": `10.${crypto.getRandomValues(new Uint8Array(3)).join(".")}`,
    },
    ...(account
      ? {
          storageState: {
            cookies: [],
            origins: [
              {
                origin: WEB_URL,
                localStorage: [{ name: KEY, value: JSON.stringify(account) }],
              },
            ],
          },
        }
      : {}),
  });
  contexts.push(context);
  return context.newPage();
}

async function signedInPage(
  browser: Browser,
  request: APIRequestContext,
  username: string,
  password: string,
) {
  if (process.env.E2E_TURNSTILE === "true") {
    const page = await newPage(browser);
    await page.goto("/");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    const login = page.getByRole("dialog", { name: "Sign in", exact: true });
    await login.getByLabel("Username or email").fill(username);
    await login.getByLabel("Password", { exact: true }).fill(password);
    await login.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(login).not.toBeVisible();
    return page;
  }
  const response = await request.post(
    `${CHAT_SERVER_URL}/auth/password/login`,
    {
      data: { username, password },
      headers: {
        "X-Forwarded-For": `10.${crypto.getRandomValues(new Uint8Array(3)).join(".")}`,
      },
    },
  );
  expect(response.ok()).toBe(true);
  const session = (await response.json()) as AccountSession;
  expect(session.profile.username).toBe(username);
  const page = await newPage(browser, accountOf(session));
  await page.goto("/");
  return page;
}

// Goes through the stand-in provider, which asks only who is signing in.
async function signInWithProvider(page: Page, who: string) {
  await page.getByRole("link", { name: "Continue with Dev sign-in" }).click();
  await page.getByLabel("Who are you?").fill(providerUser(who));
  await page.getByRole("button", { name: "Sign in" }).click();
}

async function joinAsGuest(page: Page, name: string) {
  await page.goto("/");
  await page.getByRole("button", { name: `Join ${ROOM.name}` }).click();
  await page.getByRole("textbox", { name: "Nickname" }).fill(name);
  await page.getByRole("checkbox", { name: /18 or older/ }).check();
  if (process.env.E2E_TURNSTILE === "true") {
    const challenge = page.getByRole("group", {
      name: "Human verification",
      exact: true,
    });
    for (const width of [1280, 375, 320]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(challenge).toBeVisible();
      await expect
        .poll(async () =>
          challenge.evaluate((frame) => {
            const box = frame.getBoundingClientRect();
            const dialog = frame
              .closest('[role="dialog"]')!
              .getBoundingClientRect();
            return (
              box.width > 0 &&
              box.height >= 50 &&
              frame.scrollWidth <= box.width + 1 &&
              box.left >= dialog.left &&
              box.right <= dialog.right
            );
          }),
        )
        .toBe(true);
      await expect(
        page.getByRole("button", { name: "Continue", exact: true }),
      ).toBeEnabled({ timeout: 15000 });
      await page.screenshot({
        path: test.info().outputPath(`guest-turnstile-${width}.png`),
      });
    }
    await page.setViewportSize({ width: 1280, height: 900 });
  }
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp(`/rooms/${ROOM.slug}$`));
}

// The accounts of this run with this username; the tests leave their accounts until the end.
const accountsNamed = async (name: string) =>
  (await payload.findUsers(E2E.nicknamePrefix)).filter(
    (user) => user.nickname === name,
  );

const inRoom = (page: Page) =>
  expect(page.getByRole("log", { name: ROOM.name, exact: true })).toBeVisible();

async function roomPeople(page: Page) {
  const show = page.getByRole("button", { name: "Show room members" });
  if (await show.isVisible()) await show.click();
  const people = page
    .getByRole("complementary", { name: "People in this room" })
    .getByRole("list", { name: "People", exact: true });
  await expect(people).toBeVisible();
  return people;
}

async function openPersonChat(page: Page, nickname: string) {
  const people = await roomPeople(page);
  await people
    .getByTestId("person-row")
    .filter({ has: page.getByText(nickname, { exact: true }) })
    .getByTestId("person-message")
    .click();
}

test("member profiles and sidebar requests preserve the connected chat", async ({
  browser,
  request,
}) => {
  const password = "MemberOverlayTest123";
  const aliceName = displayName("InboxA");
  const bobName = displayName("InboxB");
  await payload.createPasswordUser(username("InboxA"), aliceName, password);
  await payload.createPasswordUser(username("InboxB"), bobName, password);
  const alice = await signedInPage(
    browser,
    request,
    username("InboxA"),
    password,
  );
  const bob = await signedInPage(
    browser,
    request,
    username("InboxB"),
    password,
  );
  for (const page of [alice, bob]) {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.getByRole("button", { name: `Join ${ROOM.name}` }).click();
    await inRoom(page);
  }
  await bob.getByRole("button", { name: `Account menu: ${bobName}` }).click();
  await bob
    .getByRole("menuitem", { name: "Your profile", exact: true })
    .click();
  await expect(bob.getByRole("dialog", { name: bobName })).toBeVisible();
  const ownProfile = bob.getByRole("dialog");
  await openProfileEditor(ownProfile);
  const bio = ownProfile.getByRole("textbox", {
    name: "About",
    exact: true,
  });
  await bio.fill("Hiking and languages.");
  await ownProfile
    .getByRole("button", { name: "Save profile", exact: true })
    .click();
  await expect(
    ownProfile.getByText("Hiking and languages.", { exact: true }),
  ).toBeVisible();
  await ownProfile.getByRole("button", { name: "Close", exact: true }).click();

  const composer = alice.getByRole("textbox", { name: "Message", exact: true });
  for (let line = 0; line < 40; line++) {
    await composer.pressSequentially("line");
    await composer.press("Shift+Enter");
  }
  await alice.getByRole("button", { name: "Send", exact: true }).click();
  await expect(composer).toHaveText("");
  await composer.fill("Unsent room draft.");
  await roomPeople(alice);
  const roomViewport = alice
    .getByRole("log", { name: ROOM.name, exact: true })
    .locator("xpath=ancestor::*[@data-overlayscrollbars-viewport][1]");
  await roomViewport.evaluate((viewport) => {
    viewport.scrollTop = 150;
  });
  await expect
    .poll(() => roomViewport.evaluate((viewport) => viewport.scrollTop))
    .toBeGreaterThan(100);
  const scroll = await roomViewport.evaluate((viewport) => viewport.scrollTop);
  const bobRow = (await roomPeople(alice))
    .getByTestId("person-row")
    .filter({ has: alice.getByText(bobName, { exact: true }) });
  await bobRow.getByTestId("person-message").hover();
  await bobRow
    .getByRole("button", { name: `Actions for ${bobName}`, exact: true })
    .click();
  await alice.getByRole("menuitem", { name: "View profile" }).click();
  const profile = alice.getByRole("dialog", {
    name: bobName,
    exact: true,
  });
  await expect(
    profile.getByText("Hiking and languages.", { exact: true }),
  ).toBeVisible();
  expect(
    await alice.evaluate(() =>
      Boolean(document.activeElement?.closest('[role="dialog"]')),
    ),
  ).toBe(true);
  await expect(
    profile.getByRole("button", { name: /^Followers:/ }),
  ).toHaveCount(0);
  await profile
    .getByRole("button", { name: `Actions for ${bobName}`, exact: true })
    .click();
  await alice
    .getByRole("menuitem", { name: "Add favorite", exact: true })
    .click();
  await profile
    .getByRole("button", { name: `Actions for ${bobName}`, exact: true })
    .click();
  await expect(
    alice.getByRole("menuitem", { name: "Remove favorite", exact: true }),
  ).toBeVisible();
  await alice.keyboard.press("Escape");

  await bob
    .getByRole("textbox", { name: "Message", exact: true })
    .fill("Live while the profile is open.");
  await bob.getByRole("button", { name: "Send", exact: true }).click();
  await expect(
    alice.getByText("Live while the profile is open.", { exact: true }),
  ).toHaveCount(1);
  await profile.getByRole("button", { name: "Close", exact: true }).click();
  await expect(profile).not.toBeVisible();
  await expect(composer).toHaveText("Unsent room draft.");
  expect(
    await roomViewport.evaluate((viewport) => viewport.scrollTop),
  ).toBeCloseTo(scroll, 0);
  expect(new URL(alice.url()).pathname).toBe(`/rooms/${ROOM.slug}`);

  await openPersonChat(alice, bobName);
  await alice
    .getByRole("textbox", { name: "Your first message", exact: true })
    .fill("I enjoy hiking too. What languages are you learning?");
  await alice
    .getByRole("button", { name: /^Send(?: message request)?$/ })
    .click();
  await expect(
    alice.getByRole("textbox", { name: "Your first message", exact: true }),
  ).toHaveCount(0);
  await expect(
    alice
      .getByRole("log", { name: `Private chat with ${bobName}`, exact: true })
      .getByText("I enjoy hiking too. What languages are you learning?", {
        exact: true,
      }),
  ).toBeVisible();
  await alice
    .getByRole("button", { name: "Back to room", exact: true })
    .click();

  await openPersonChat(bob, aliceName);
  const requestChat = bob.getByRole("log", {
    name: `Private chat with ${aliceName}`,
    exact: true,
  });
  await expect(
    requestChat.getByText(
      "I enjoy hiking too. What languages are you learning?",
      {
        exact: true,
      },
    ),
  ).toBeVisible();
  await bob.getByRole("button", { name: "Accept", exact: true }).click();
  await expect(
    bob.getByRole("button", { name: "Accept", exact: true }),
  ).toHaveCount(0);
  await bob.getByRole("button", { name: "Back to room", exact: true }).click();

  await alice.setViewportSize({ width: 375, height: 700 });
  await openPersonChat(alice, bobName);
  const messages = alice.getByRole("log", {
    name: `Private chat with ${bobName}`,
    exact: true,
  });
  await expect(messages).toBeVisible();
  const memberComposer = alice.getByRole("textbox", {
    name: "Message",
    exact: true,
  });
  await memberComposer.fill("A member follow-up that will expire in 24 hours.");
  await alice.getByRole("button", { name: "Send", exact: true }).click();
  await expect(
    messages.getByText("A member follow-up that will expire in 24 hours.", {
      exact: true,
    }),
  ).toBeVisible();
  expect(
    await alice.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await alice
    .getByRole("button", { name: "Back to room", exact: true })
    .click();
  await expect(messages).not.toBeVisible();
  await expect(composer).toHaveText("Unsent room draft.");
  expect(new URL(alice.url()).pathname).toBe(`/rooms/${ROOM.slug}`);
});

test("lobby loading keeps the room heading and saved account menu stable", async ({
  browser,
}) => {
  const page = await newPage(browser);
  const chatName = displayName("Load");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.getByRole("button", { name: `Join ${ROOM.name}` }).click();
  await signInWithProvider(page, "load");
  await page.getByLabel("Username").fill(username("Load"));
  await page.getByLabel("Display name").fill(chatName);
  await page.getByRole("checkbox", { name: /18 or older/ }).check();
  await page.getByRole("button", { name: "Create account" }).click();
  await inRoom(page);

  await page.addInitScript(() => {
    Reflect.set(window, "settingsFlashed", false);
    new MutationObserver(() => {
      if (document.querySelector('header button[aria-label="Settings"]'))
        Reflect.set(window, "settingsFlashed", true);
    }).observe(document, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["aria-label"],
    });
  });

  for (const width of [1280, 375, 320]) {
    await page.setViewportSize({ width, height: 900 });
    let release!: () => void;
    const responsesReady = new Promise<void>((resolve) => {
      release = resolve;
    });
    const waiting = new Set<string>();
    await page.route(/\/(?:rooms|api\/session\/renew)$/, async (route) => {
      waiting.add(new URL(route.request().url()).pathname);
      await responsesReady;
      await route.continue();
    });
    try {
      await page.goto("/", { waitUntil: "domcontentloaded" });
      const lobby = page.getByRole("region", { name: "Explore rooms" });
      const heading = lobby.getByRole("heading", {
        name: "Good conversations start with a hello",
      });
      const intro = lobby.getByText(
        "Pick a room to start chatting. No account needed",
      );
      const menu = page.getByRole("button", {
        name: `Account menu: ${chatName}`,
      });
      await expect(lobby.getByRole("status")).toContainText("Loading rooms");
      await expect(menu).toBeVisible();
      await expect
        .poll(() => waiting.has("/rooms") && waiting.has("/api/session/renew"))
        .toBe(true);
      await expect(lobby).toHaveAttribute("aria-busy", "true");
      const before = {
        heading: (await heading.boundingBox())!,
        intro: (await intro.boundingBox())!,
        menu: (await menu.boundingBox())!,
      };
      expect(
        await page.evaluate(() => Reflect.get(window, "settingsFlashed")),
      ).toBe(false);
      await page.screenshot({
        path: test.info().outputPath(`lobby-loading-${width}.png`),
      });

      release();
      await expect(
        lobby.getByRole("button", { name: `Join ${ROOM.name}` }),
      ).toBeVisible();
      for (const [element, position] of [
        [heading, before.heading],
        [intro, before.intro],
        [menu, before.menu],
      ] as const) {
        await expect
          .poll(async () =>
            Math.abs((await element.boundingBox())!.y - position.y),
          )
          .toBeLessThanOrEqual(1);
      }
      expect(
        await page.evaluate(() => Reflect.get(window, "settingsFlashed")),
      ).toBe(false);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      ).toBe(true);
      await page.screenshot({
        path: test.info().outputPath(`lobby-loaded-${width}.png`),
      });
    } finally {
      release();
      await page.unrouteAll({ behavior: "wait" });
    }
  }
});

test("accounts share display names with distinct public identities and private recipients", async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const chatName = displayName("Shared");
  const first = await newPage(browser);
  const second = await newPage(browser);
  for (const [index, page] of [first, second].entries()) {
    await joinAsGuest(page, chatName);
    await inRoom(page);
    await page
      .getByRole("button", { name: `Account menu: ${chatName}` })
      .click();
    await page
      .getByRole("menuitem", { name: "Claim account", exact: true })
      .click();
    const form = page.getByRole("dialog", { name: "Claim account" });
    await form
      .getByLabel("Username", { exact: true })
      .fill(username(`Shared${index}`));
    await form
      .getByLabel("Password", { exact: true })
      .fill("SharedIdentity123");
    await form.getByLabel("Confirm password").fill("SharedIdentity123");
    await form
      .getByRole("button", { name: "Claim account", exact: true })
      .click();
    await page
      .getByRole("dialog", { name: chatName })
      .getByRole("button", { name: "Close", exact: true })
      .click();
    await inRoom(page);
    await roomPeople(page);
    await expect(
      page
        .getByRole("complementary", { name: "People in this room" })
        .getByRole("list", { name: "People" })
        .getByTestId("person-row")
        .filter({ hasText: "(you)" })
        .getByRole("button", {
          name: index === 0 ? `Profile: ${chatName}` : /\u00b7 [A-Z0-9]{8,}$/,
          exact: true,
        }),
    ).toBeVisible();
    await page
      .getByRole("textbox", { name: "Message", exact: true })
      .fill(`Shared author ${index}`);
    await page.getByRole("button", { name: "Send", exact: true }).click();
    await expect(
      page
        .getByRole("log", { name: ROOM.name, exact: true })
        .getByText(`Shared author ${index}`, { exact: true }),
    ).toBeVisible();
  }
  const observer = await newPage(browser);
  await observer.setViewportSize({ width: 1280, height: 900 });
  const observerName = displayName("Watch");
  await joinAsGuest(observer, observerName);
  await inRoom(observer);
  const people = await roomPeople(observer);
  const recipients = people.getByRole("button", {
    name: new RegExp(`^Message ${chatName}`),
  });
  await expect(recipients).toHaveCount(2);
  expect(await recipients.nth(0).getAttribute("aria-label")).not.toBe(
    await recipients.nth(1).getAttribute("aria-label"),
  );
  const own = first
    .getByRole("complementary", { name: "People in this room" })
    .getByRole("list", { name: "People" })
    .getByTestId("person-row")
    .filter({ hasText: "(you)" });
  const profileLabel = (await own
    .getByRole("button", { name: /^Profile:/ })
    .getAttribute("aria-label"))!;
  const tag = profileLabel.split(" \u00b7 ")[1]!;
  const targetRow = people.getByTestId("person-row").filter({
    has: observer.getByRole("button", {
      name: `Message ${chatName} \u00b7 ${tag}`,
      exact: true,
    }),
  });
  await targetRow.getByTestId("person-message").hover();
  await targetRow
    .getByRole("button", {
      name: profileLabel.replace("Profile:", "Actions for"),
      exact: true,
    })
    .click();
  await observer.getByRole("menuitem", { name: "View profile" }).click();
  const viewedProfile = observer.getByRole("dialog");
  await expect(
    viewedProfile.getByRole("heading", { name: chatName, exact: true }),
  ).toBeVisible();
  await observer.keyboard.press("Escape");
  await viewedProfile.waitFor({ state: "detached" });
  await people
    .getByRole("button", {
      name: `Message ${chatName} \u00b7 ${tag}`,
      exact: true,
    })
    .click();
  const privateText = `Private target ${RUN}`;
  const composer = observer.getByRole("textbox", {
    name: "Your first message",
    exact: true,
  });
  await composer.fill(privateText);
  await observer
    .getByRole("button", { name: /^Send(?: message request)?$/ })
    .click();
  await openPersonChat(first, observerName);
  await expect(
    first.getByRole("log", { name: `Private chat with ${observerName}` }),
  ).toContainText(privateText);
  await expect(second.getByText(privateText, { exact: true })).toHaveCount(0);
  await observer
    .getByRole("button", { name: "Back to room", exact: true })
    .click();
  for (const width of [1280, 375, 320]) {
    await observer.setViewportSize({ width, height: 900 });
    await expect(
      observer.getByText("Shared author 0", { exact: true }),
    ).toBeVisible();
    await expect(
      observer.getByText("Shared author 1", { exact: true }),
    ).toBeVisible();
    await expect
      .poll(() =>
        observer.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      )
      .toBe(true);
    await observer.screenshot({
      path: test.info().outputPath(`shared-identities-${width}.png`),
    });
  }
});

test("notification choices follow the account into a different browser", async ({
  browser,
  request,
}) => {
  const chatName = displayName("Sounds");
  const handle = username("Sounds");
  const password = "SoundSettings123";
  await payload.createPasswordUser(handle, chatName, password);
  const page = await signedInPage(browser, request, handle, password);
  await page.getByRole("button", { name: `Join ${ROOM.name}` }).click();
  await inRoom(page);
  const openSettings = async (target: Page) => {
    await target
      .getByRole("button", { name: `Account menu: ${chatName}` })
      .click();
    await target
      .getByRole("menuitem", { name: "Settings", exact: true })
      .click();
    const dialog = target.getByRole("dialog", {
      name: "Settings",
      exact: true,
    });
    await expect(
      dialog.getByRole("checkbox", { name: "Warnings", exact: true }),
    ).toBeEnabled();
    return dialog;
  };
  const settings = await openSettings(page);
  await settings.getByRole("checkbox", { name: "Warnings" }).check();
  await settings.getByRole("checkbox", { name: "People joining" }).check();
  await settings.getByRole("button", { name: "Sound for Warnings" }).click();
  await page.getByRole("option", { name: "Bell", exact: true }).click();
  await settings
    .getByRole("button", { name: "Sound for People joining" })
    .click();
  await page.getByRole("option", { name: "Wood", exact: true }).click();
  const volume = settings.getByRole("slider", { name: "Volume" });
  const saved = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === "/me/notifications" &&
      response.request().method() === "PATCH" &&
      response.request().postDataJSON().volume === 0.37 &&
      response.ok(),
  );
  await volume.focus();
  await volume.press("Home");
  for (let step = 0; step < 37; step += 1) await volume.press("ArrowRight");
  await saved;
  await expect(settings.getByText("Saved", { exact: true })).toHaveCount(0);
  const otherBrowser = await signedInPage(browser, request, handle, password);
  await expect(
    otherBrowser.getByRole("button", { name: `Account menu: ${chatName}` }),
  ).toBeVisible();
  const restored = await openSettings(otherBrowser);
  await expect(
    restored.getByRole("checkbox", { name: "Private message sounds" }),
  ).not.toBeChecked();
  await expect(
    restored.getByRole("checkbox", { name: "Warnings" }),
  ).toBeChecked();
  await expect(
    restored.getByRole("checkbox", { name: "People joining" }),
  ).toBeChecked();
  await expect(
    restored.getByRole("button", { name: "Sound for Warnings" }),
  ).toHaveText("Bell");
  await expect(
    restored.getByRole("button", { name: "Sound for People joining" }),
  ).toHaveText("Wood");
  await expect(restored.getByRole("slider", { name: "Volume" })).toHaveValue(
    "37",
  );
  expect(
    await otherBrowser.evaluate(() =>
      localStorage.getItem("chatter.notificationSound"),
    ),
  ).toBeNull();
});

for (const width of [375, 1280]) {
  test(`guest account navigation is separate from their profile at ${width}px`, async ({
    browser,
  }) => {
    const page = await newPage(browser);
    await page.setViewportSize({ width, height: 900 });
    const chatName = displayName(`Nav${width}`);
    await joinAsGuest(page, chatName);
    await inRoom(page);
    await expect(
      page
        .getByRole("banner")
        .getByRole("button", { name: "Sign in", exact: true }),
    ).toHaveCount(0);
    await page
      .getByRole("button", { name: `Account menu: ${chatName}` })
      .click();
    await expect(
      page.getByRole("menuitem", { name: "Sign in to an existing account" }),
    ).toBeVisible();
    await page
      .getByRole("menuitem", { name: "Claim account", exact: true })
      .click();
    const creation = page.getByRole("dialog", {
      name: "Claim account",
      exact: true,
    });
    await expect(
      creation.getByRole("link", { name: "Continue with Dev sign-in" }),
    ).toBeVisible();
    await expect(
      creation.getByLabel("Password", { exact: true }),
    ).toBeVisible();
    await expect(creation.getByLabel("Confirm password")).toBeVisible();
    await expect(
      creation.getByRole("button", { name: "Use a password", exact: true }),
    ).toHaveCount(0);
    await expect(
      creation.getByRole("button", { name: "Back", exact: true }),
    ).toHaveCount(0);
    await creation.getByRole("button", { name: "Close", exact: true }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page
      .getByRole("button", { name: `Account menu: ${chatName}` })
      .click();
    await page
      .getByRole("menuitem", { name: "Your profile", exact: true })
      .click();
    const profile = page.getByRole("dialog", { name: "Your profile" });
    await expect(profile.getByText("Guest", { exact: true })).toBeVisible();
    await expect(profile.getByRole("link")).toHaveCount(0);
    await expect(profile.locator("input")).toHaveCount(0);
    await expect(
      profile.getByRole("button", { name: "Sign out", exact: true }),
    ).toHaveCount(0);
    await profile
      .getByRole("button", { name: "Claim account", exact: true })
      .click();
    await expect(creation.getByLabel("Confirm password")).toBeVisible();
    await creation.getByRole("button", { name: "Close", exact: true }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page
      .getByRole("button", { name: `Account menu: ${chatName}` })
      .click();
    await page
      .getByRole("menuitem", { name: "Sign in to an existing account" })
      .click();
    await expect(
      page
        .getByRole("dialog", { name: "Sign in", exact: true })
        .getByRole("heading", { name: "Sign in", exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Close", exact: true }).click();
    await page
      .getByRole("button", { name: `Account menu: ${chatName}` })
      .click();
    await page
      .getByRole("menuitem", { name: "End guest session", exact: true })
      .click();
    await expect(
      page.getByRole("region", { name: "Explore rooms" }),
    ).toBeVisible();
    await expect(
      page
        .getByRole("banner")
        .getByRole("button", { name: "Sign in", exact: true }),
    ).toBeVisible();
  });
}

test(
  "a guest claims their profile with a password and can sign in again from the header",
  { tag: "@smoke" },
  async ({ browser }) => {
    test.setTimeout(120_000);
    const page = await newPage(browser);
    const chatName = displayName("Pass");
    const handle = username("Pass");
    const password = "A private password for this test 1";
    if (process.env.E2E_TURNSTILE === "true") {
      const missing = await page.request.post(
        `${CHAT_SERVER_URL}/auth/password/login`,
        { data: { username: handle, password } },
      );
      expect(missing.status()).toBe(400);
      expect(await missing.json()).toEqual({ error: "human_check_required" });
    }
    const birthDate = `${new Date().getUTCFullYear() - 35}-01-01`;
    const presenceFrames: string[] = [];
    page.on("requestfinished", async (request) => {
      if (
        request.method() !== "GET" ||
        !request.url().includes("/socket.io/") ||
        !request.url().includes("transport=polling")
      )
        return;
      const response = await request.response();
      if (!response) throw new Error("Missing polling response");
      const payload = await response.text();
      if (payload.includes('"room:presence"')) presenceFrames.push(payload);
    });
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    await joinAsGuest(page, chatName);
    await inRoom(page);
    await page
      .getByRole("button", { name: `Account menu: ${chatName}` })
      .click();
    await page.getByRole("menuitem", { name: "Your profile" }).click();
    const profile = page.getByRole("dialog", { name: "Your profile" });
    await openProfileEditor(profile);
    const dateField = profile.getByRole("group", { name: "Date of birth" });
    const day = dateField.getByLabel("Day", { exact: true });
    const month = dateField.getByRole("button", { name: "Month", exact: true });
    const year = dateField.getByLabel("Year", { exact: true });
    await day.fill("1");
    await month.click();
    await page.getByRole("option", { name: "January", exact: true }).click();
    await year.fill(birthDate.slice(0, 4));
    await expect(profile.getByText("35 years old")).toBeVisible();
    for (const width of [1280, 375]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(dateField).toBeVisible();
      const fits = await dateField.evaluate((field) => {
        const box = field.getBoundingClientRect();
        const dialog = field
          .closest('[role="dialog"]')!
          .getBoundingClientRect();
        return (
          box.left >= dialog.left &&
          box.right <= dialog.right &&
          Array.from(field.querySelectorAll("input, button")).every(
            (control) => {
              const bounds = control.getBoundingClientRect();
              return (
                bounds.left >= box.left &&
                bounds.right <= box.right &&
                bounds.width > 0
              );
            },
          )
        );
      });
      expect(fits).toBe(true);
      await month.click();
      const months = page.getByRole("listbox");
      await expect(months).toBeVisible();
      const popup = await months.boundingBox();
      expect(popup!.x).toBeGreaterThanOrEqual(0);
      expect(popup!.x + popup!.width).toBeLessThanOrEqual(width);
      await page.screenshot({
        path: test.info().outputPath(`birth-date-${width}.png`),
      });
      await page.keyboard.press("Escape");
      await expect(months).not.toBeVisible();
    }
    await profile.getByRole("button", { name: "Save", exact: true }).click();
    await expect(
      profile.getByRole("button", { name: "Edit profile" }),
    ).toBeVisible();
    await expect(
      profile.getByRole("definition").filter({ hasText: /^35$/ }),
    ).toBeVisible();
    await expect
      .poll(() => presenceFrames.some((frame) => frame.includes('"age":35')))
      .toBe(true);
    expect(
      presenceFrames.every(
        (frame) => !frame.includes("birthDate") && !frame.includes(birthDate),
      ),
    ).toBe(true);
    await page.reload();
    await expect(
      page.locator(`[role="log"][aria-label="${ROOM.name}"]`),
    ).toBeVisible();
    await expect(profile).toBeVisible();
    const editProfile = profile.getByRole("button", { name: "Edit profile" });
    await expect(
      editProfile.or(
        profile.getByRole("button", { name: "Save", exact: true }),
      ),
    ).toBeVisible();
    if (await editProfile.isVisible()) await editProfile.click();
    await expect(day).toHaveValue("01");
    await expect(month).toHaveText("January");
    await expect(year).toHaveValue(birthDate.slice(0, 4));
    await profile.getByRole("button", { name: "Cancel", exact: true }).click();
    await profile
      .getByRole("button", { name: "Claim account", exact: true })
      .click();
    const registration = page.getByRole("dialog", { name: "Claim account" });
    await expect(registration.getByRole("alert")).toHaveCount(0);
    const strength = registration.getByRole("meter", {
      name: "Password strength",
    });
    await expect(strength).toBeVisible();
    await expect(
      registration.getByText("Password strength", { exact: true }),
    ).toHaveCount(0);
    for (const width of [1280, 375]) {
      await page.setViewportSize({ width, height: 900 });
      const inputBounds = await registration
        .getByLabel("Password", { exact: true })
        .boundingBox();
      const meterBounds = await strength.boundingBox();
      const gap = meterBounds!.y - inputBounds!.y - inputBounds!.height;
      expect(gap).toBeGreaterThanOrEqual(0);
      expect(gap).toBeLessThanOrEqual(8);
      await page.screenshot({
        path: test.info().outputPath(`claim-strength-${width}.png`),
      });
    }
    await page.setViewportSize({ width: 1280, height: 900 });
    await registration.getByLabel("Username", { exact: true }).fill("!");
    await registration.getByLabel("Password", { exact: true }).fill("short1");
    await registration.getByLabel("Confirm password").fill("other1");
    await expect(registration.getByRole("alert")).toHaveCount(0);
    await registration
      .getByRole("button", { name: "Claim account", exact: true })
      .click();
    await expect(registration.getByRole("alert")).toHaveCount(3);
    await expect(registration.locator("#claim-password-hint")).toContainText(
      "8-128 characters",
    );
    await expect(
      registration.getByText(
        "Use 8-128 characters with uppercase, lowercase and a number.",
        { exact: true },
      ),
    ).toHaveCount(0);
    for (const id of [
      "claim-username",
      "claim-password",
      "claim-confirmation",
    ]) {
      const field = registration.locator(`#${id}`);
      const message = registration.locator(`#${id}-hint`);
      await expect(field).toHaveAttribute("aria-invalid", "true");
      await expect(message).toBeVisible();
      const fieldBounds = await field.boundingBox();
      const messageBounds = await message.boundingBox();
      expect(messageBounds!.y).toBeGreaterThanOrEqual(
        fieldBounds!.y + fieldBounds!.height,
      );
    }
    await page.screenshot({
      path: test.info().outputPath("claim-short-password.png"),
    });
    await registration.getByLabel("Username", { exact: true }).fill(handle);
    await expect(
      registration.getByLabel("Username", { exact: true }),
    ).not.toHaveAttribute("aria-invalid", "true");
    await registration.getByLabel("Password", { exact: true }).fill(password);
    await expect(
      registration.getByLabel("Password", { exact: true }),
    ).not.toHaveAttribute("aria-invalid", "true");
    await expect(registration.getByLabel("Confirm password")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    await registration
      .getByLabel("Confirm password")
      .fill("a different password");
    await registration
      .getByRole("button", { name: "Claim account", exact: true })
      .click();
    await expect(registration.getByRole("alert")).toContainText(
      "The passwords do not match",
    );
    await registration.getByLabel("Confirm password").fill(password);
    await registration
      .getByRole("button", { name: "Claim account", exact: true })
      .click();
    await expect(page.getByRole("dialog", { name: chatName })).toBeVisible();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Close" })
      .click();
    await page
      .getByRole("button", { name: `Account menu: ${chatName}` })
      .click();
    await page.getByRole("menuitem", { name: "Account settings" }).click();
    const accountSettings = page.getByRole("dialog", {
      name: "Account settings",
    });
    await expect(
      accountSettings.getByText("Signed in with", { exact: true }),
    ).toBeVisible();
    await expect(
      accountSettings.getByText("Password", { exact: true }),
    ).toBeVisible();
    await accountSettings.getByRole("button", { name: "Close" }).click();
    await inRoom(page);
    const [account] = await accountsNamed(handle);
    expect(account).toMatchObject({
      provider: "password",
      nickname: handle,
      displayName: chatName,
      birthDate,
    });
    expect(account).not.toHaveProperty("passwordHash");
    expect(
      await page.evaluate(() => localStorage.getItem("chatter.account")),
    ).not.toContain(password);

    await page
      .getByRole("button", { name: `Account menu: ${chatName}` })
      .click();
    await page
      .getByRole("menuitem", { name: "Account settings", exact: true })
      .click();
    const renamedHandle = username("Pass3");
    for (const nextUsername of [username("Pass2"), renamedHandle]) {
      await accountSettings
        .getByRole("button", { name: "Edit username" })
        .click();
      await expect(
        accountSettings.getByLabel("Username", { exact: true }),
      ).toHaveValue(
        nextUsername === renamedHandle ? username("Pass2") : handle,
      );
      await accountSettings
        .getByLabel("Username", { exact: true })
        .fill(nextUsername);
      for (const width of [1280, 375]) {
        await page.setViewportSize({ width, height: 900 });
        expect(
          await accountSettings.evaluate(
            (dialog) => dialog.scrollWidth <= dialog.clientWidth,
          ),
        ).toBe(true);
        await page.screenshot({
          path: test.info().outputPath(`username-${nextUsername}-${width}.png`),
        });
      }
      await accountSettings
        .getByRole("button", { name: "Save", exact: true })
        .click();
      await expect(
        accountSettings.getByRole("button", { name: "Edit username" }),
      ).toBeVisible();
      await expect
        .poll(() =>
          page.evaluate(
            () =>
              JSON.parse(localStorage.getItem("chatter.account") ?? "null")
                ?.username,
          ),
        )
        .toBe(nextUsername);
    }
    expect(await accountsNamed(handle)).toEqual([]);
    expect((await accountsNamed(renamedHandle))[0]?.id).toBe(account.id);
    expect(
      presenceFrames.every(
        (frame) =>
          !frame.includes('"username"') && !frame.includes(renamedHandle),
      ),
    ).toBe(true);
    await accountSettings
      .getByRole("button", { name: "Close", exact: true })
      .click();

    await accountSettings.waitFor({ state: "detached" });
    await page
      .getByRole("button", { name: `Account menu: ${chatName}` })
      .click();
    await page.getByRole("menuitem", { name: "Sign out", exact: true }).click();
    await expect
      .poll(() => page.evaluate(() => localStorage.getItem("chatter.account")))
      .toBeNull();
    await expect(
      page.getByRole("region", { name: "Explore rooms" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    const login = page.getByRole("dialog", { name: "Sign in" });
    await expect(
      login.getByRole("link", { name: "Continue with Dev sign-in" }),
    ).toBeVisible();
    await login
      .getByLabel("Username or email")
      .fill(renamedHandle.toUpperCase());
    await login.getByLabel("Password", { exact: true }).fill(password);
    await login.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(
      page.getByRole("button", { name: `Account menu: ${chatName}` }),
    ).toBeVisible();
    await page.getByRole("button", { name: `Join ${ROOM.name}` }).click();
    await inRoom(page);
    await page
      .getByRole("button", { name: `Account menu: ${chatName}` })
      .click();
    await page
      .getByRole("menuitem", { name: "Your profile", exact: true })
      .click();
    await expect(page.getByRole("dialog", { name: chatName })).toBeVisible();
    const memberProfile = page.getByRole("dialog");
    await openProfileEditor(memberProfile);
    await expect(memberProfile.getByLabel("Day", { exact: true })).toHaveValue(
      "01",
    );
    await expect(
      memberProfile.getByRole("button", { name: "Month", exact: true }),
    ).toHaveText("January");
    await expect(memberProfile.getByLabel("Year", { exact: true })).toHaveValue(
      birthDate.slice(0, 4),
    );
    await expect(memberProfile.getByText("35 years old")).toBeVisible();
    await memberProfile
      .getByRole("button", { name: "Close", exact: true })
      .click();
    await page
      .getByRole("dialog", { name: chatName })
      .getByRole("button", { name: "Close", exact: true })
      .click();
    await page
      .getByRole("button", { name: `Account menu: ${chatName}` })
      .click();
    await page.getByRole("menuitem", { name: "Account settings" }).click();
    await expect(
      accountSettings.getByText(renamedHandle, { exact: true }),
    ).toBeVisible();
    expect(errors).toEqual([]);
  },
);

test("a guest connects a provider, keeps their identity, shares public names, and can sign in elsewhere", async ({
  browser,
}) => {
  const chatName = displayName("Anna");
  const handle = username("Anna");
  const page = await newPage(browser);
  await joinAsGuest(page, chatName);
  await inRoom(page);

  // The profile in the header is where a guest makes an account.
  await page.getByRole("button", { name: `Account menu: ${chatName}` }).click();
  await page.getByRole("menuitem", { name: "Your profile" }).click();
  await page
    .getByRole("dialog", { name: "Your profile" })
    .getByRole("button", { name: "Claim account", exact: true })
    .click();
  await signInWithProvider(page, "anna");

  // The form starts from who the guest was: the name they had, and a username made from it.
  await expect(page.getByLabel("Display name")).toHaveValue(chatName);
  await expect(page.getByLabel("Username")).toHaveValue(handle);
  await page.getByRole("checkbox", { name: /18 or older/ }).check();
  await page.getByRole("button", { name: "Create account" }).click();

  // Back in the same room, as the same person, now with an account.
  await inRoom(page);
  await page.getByRole("button", { name: `Account menu: ${chatName}` }).click();
  await page.getByRole("menuitem", { name: "Account settings" }).click();
  await expect(page.getByText("Signed in with", { exact: true })).toBeVisible();
  await expect(
    page
      .getByRole("dialog")
      .locator("dl")
      .getByText("Dev sign-in", { exact: true }),
  ).toBeVisible();

  const [account] = await accountsNamed(handle);
  expect(account).toMatchObject({
    nickname: handle,
    displayName: chatName,
    provider: "dev",
    email: `${providerUser("anna")}@dev.test`,
  });
  expect(account?.picture).toMatch(
    /^(lorelei|pixel-art|critters|thumbs):[a-z0-9]{10}$/,
  );

  for (const taken of [chatName, handle]) {
    const other = await newPage(browser);
    await joinAsGuest(other, taken);
    await inRoom(other);
    await expect(
      other.getByRole("button", { name: `Account menu: ${taken}` }),
    ).toBeVisible();
  }

  // Another browser: the same provider account is the same account, and comes back into the room without being asked who it is.
  const elsewhere = await newPage(browser);
  await elsewhere.goto("/");
  await elsewhere.getByRole("button", { name: `Join ${ROOM.name}` }).click();
  await signInWithProvider(elsewhere, "anna");
  await inRoom(elsewhere);
  await expect(
    elsewhere.getByRole("button", { name: `Account menu: ${chatName}` }),
  ).toBeVisible();
  expect(await accountsNamed(handle)).toHaveLength(1);
});

test("somebody makes an account from the lobby, chooses who they are, and can delete it", async ({
  browser,
}) => {
  const chatName = displayName("Bea");
  const handle = username("Bea");
  const page = await newPage(browser);
  await page.goto("/");

  await page.getByRole("button", { name: `Join ${ROOM.name}` }).click();
  await signInWithProvider(page, "bea");

  // Nobody has this provider account yet, so they choose a username, a name, an avatar and accept the terms.
  await expect(
    page.getByRole("heading", { name: "Create your account" }),
  ).toBeVisible();

  // A space cannot be typed into the username; extra spaces in the display name are taken out when it is sent.
  const usernameBox = page.getByLabel("Username");
  await usernameBox.fill(`${handle} x`);
  await expect(usernameBox).toHaveValue(`${handle}x`);
  await usernameBox.fill(handle);
  await page.getByLabel("Display name").fill(`E2EAcc  Bea  ${RUN}`);
  const gender = page.getByRole("radio", { name: "Female", exact: true });
  await gender.locator("..").click();
  await expect(gender).toBeChecked();
  const picture = page.getByRole("radio", { name: "Avatar 2", exact: true });
  await picture.locator("..").click();
  await expect(picture).toBeChecked();
  const chosenPicture = await page
    .getByRole("radio", { name: "Avatar 2" })
    .inputValue();
  await page.getByRole("checkbox", { name: /18 or older/ }).check();
  await page.getByRole("button", { name: "Create account" }).click();

  // Back in the room that was being joined, signed in, and not asked for a nickname.
  await inRoom(page);
  await expect(
    page.getByRole("button", { name: `Account menu: ${chatName}` }),
  ).toBeVisible();
  expect(await accountsNamed(handle)).toEqual([
    expect.objectContaining({
      nickname: handle,
      displayName: chatName,
      picture: chosenPicture,
      avatar: "female",
    }),
  ]);

  // Deleting the account removes it, and both names are free for anybody again.
  await page.getByRole("button", { name: `Account menu: ${chatName}` }).click();
  await page.getByRole("menuitem", { name: "Account settings" }).click();
  await page.getByRole("button", { name: "Delete my account" }).click();
  await page.getByRole("button", { name: "Yes, delete my account" }).click();

  await expect(
    page.getByRole("region", { name: "Explore rooms" }),
  ).toBeVisible();
  await expect.poll(async () => (await accountsNamed(handle)).length).toBe(0);

  const guest = await newPage(browser);
  await joinAsGuest(guest, chatName);
  await inRoom(guest);
});

test("an account is edited from the lobby, where it is only shown until it is asked to change", async ({
  browser,
}) => {
  const chatName = displayName("Cleo");
  const renamed = displayName("Cleo2");
  const handle = username("Cleo");
  const renamedHandle = username("Cleo2");
  const finalHandle = username("Cleo3");
  const page = await newPage(browser);
  await page.goto("/");

  await page.getByRole("button", { name: `Join ${ROOM.name}` }).click();
  await signInWithProvider(page, "cleo");
  await page.getByLabel("Username").fill(handle);
  await page.getByLabel("Display name").fill(chatName);
  await page.getByRole("checkbox", { name: /18 or older/ }).check();
  await page.getByRole("button", { name: "Create account" }).click();
  await inRoom(page);

  // A tab with no chat connection yet (the connection is what the tab kept): the lobby's profile shows who they are,
  // and changes the account itself.
  await page.evaluate(() => sessionStorage.clear());
  await page.goto("/");
  await page.getByRole("button", { name: `Account menu: ${chatName}` }).click();
  await page.getByRole("menuitem", { name: "Account settings" }).click();
  const settings = page.getByRole("dialog", { name: "Account settings" });
  await expect(
    settings.getByRole("definition").filter({ hasText: "Dev sign-in" }),
  ).toBeVisible();
  await settings.getByRole("button", { name: "Edit username" }).click();
  await expect(settings.getByLabel("Username", { exact: true })).toHaveValue(
    handle,
  );
  await settings.getByLabel("Username", { exact: true }).fill(renamedHandle);
  await settings.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    settings.getByRole("button", { name: "Edit username" }),
  ).toBeVisible();
  await settings.getByRole("button", { name: "Close", exact: true }).click();
  await page.getByRole("button", { name: `Account menu: ${chatName}` }).click();
  await page.getByRole("menuitem", { name: "Your profile" }).click();
  await expect(page.getByRole("dialog", { name: chatName })).toBeVisible();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: chatName })).toBeVisible();
  await expect(dialog.getByText("Not specified").first()).toBeVisible();
  await expect(dialog.getByLabel("Display name")).toHaveCount(0);

  await openProfileEditor(dialog);
  await dialog.getByLabel("Display name").fill(renamed);
  const birthYear = String(new Date().getUTCFullYear() - 33);
  await dialog.getByLabel("Day", { exact: true }).fill("1");
  await dialog.getByRole("button", { name: "Month", exact: true }).click();
  await page.getByRole("option", { name: "January", exact: true }).click();
  await dialog.getByLabel("Year", { exact: true }).fill(birthYear);
  await dialog.getByRole("button", { name: "Gender", exact: true }).click();
  await page.getByRole("option", { name: "Man", exact: true }).click();
  await dialog.getByRole("button", { name: "Save profile" }).click();

  await expect(
    dialog.getByRole("button", { name: "Edit profile" }),
  ).toBeVisible();
  await expect(
    dialog.getByRole("heading", { name: renamed, exact: true }),
  ).toBeVisible();
  await expect(dialog.getByText("33", { exact: true })).toBeVisible();
  await expect(dialog.getByText("Man", { exact: true })).toBeVisible();
  await expect
    .poll(() => accountsNamed(renamedHandle))
    .toEqual([
      expect.objectContaining({ displayName: renamed, avatar: "male" }),
    ]);

  await expect(page).toHaveURL(
    (url) => url.searchParams.get("dialog") === "profile",
  );
  await page.reload();
  await expect(page.getByRole("dialog", { name: renamed })).toBeVisible();
  await expect(dialog.getByText("33", { exact: true })).toBeVisible();
  await expect(
    dialog.getByRole("heading", { name: renamed, exact: true }),
  ).toBeVisible();

  await openProfileEditor(dialog);
  await expect(dialog.getByLabel("Display name")).toHaveValue(renamed);
  await dialog.getByLabel("Display name").fill(displayName("Cleo3"));
  const cooldown = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === "/me" &&
      response.request().method() === "PATCH" &&
      response.status() === 429,
  );
  await dialog.getByRole("button", { name: "Save profile" }).click();
  const cooldownBody = await (await cooldown).json();
  expect(cooldownBody.error).toBe("display_name_cooldown");
  expect(cooldownBody.retryAfterSeconds).toBeGreaterThan(0);
  await expect(dialog.getByRole("alert")).toContainText("display name again");
  await expect(dialog.getByLabel("Display name")).toHaveValue(
    displayName("Cleo3"),
  );
  await page.screenshot({
    path: test.info().outputPath("display-name-cooldown.png"),
  });
  await dialog.getByLabel("Display name").fill(renamed);
  await dialog.getByRole("button", { name: "Gender", exact: true }).click();
  await page.getByRole("option", { name: "Woman", exact: true }).click();
  await dialog.getByRole("button", { name: "Save profile" }).click();
  await expect(
    dialog.getByRole("button", { name: "Edit profile", exact: true }),
  ).toBeVisible();
  await expect(dialog.getByText("Woman", { exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: "Close" }).click();
  await page.getByRole("button", { name: `Account menu: ${renamed}` }).click();
  await page.getByRole("menuitem", { name: "Account settings" }).click();
  await settings.getByRole("button", { name: "Edit username" }).click();
  await expect(settings.getByLabel("Username", { exact: true })).toHaveValue(
    renamedHandle,
  );
  await settings.getByLabel("Username", { exact: true }).fill(finalHandle);
  await settings.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    settings.getByRole("button", { name: "Edit username" }),
  ).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          JSON.parse(localStorage.getItem("chatter.account") ?? "null")
            ?.username,
      ),
    )
    .toBe(finalHandle);
  expect(await accountsNamed(renamedHandle)).toEqual([]);

  // Joining a room afterwards is as the new name.
  await settings.getByRole("button", { name: "Close" }).click();
  await page.getByRole("button", { name: `Join ${ROOM.name}` }).click();
  await inRoom(page);
  await expect(
    page.getByRole("button", { name: `Account menu: ${renamed}` }),
  ).toBeVisible();
});
