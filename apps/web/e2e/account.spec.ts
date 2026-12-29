import {
  expect,
  test,
  type Browser,
  type BrowserContext,
  type Page,
} from "@playwright/test";

import { waitForRooms } from "./chatServer";
import { E2E } from "./constants";
import { PayloadApi } from "./payload";

const RUN = crypto.randomUUID().slice(0, 8);
const ROOM = {
  name: `E2E Accounts ${RUN}`,
  slug: `${E2E.slugPrefix}accounts-${RUN}`,
  maxMembers: 10,
};
const payload = new PayloadApi();
let roomId = 0;
const contexts: BrowserContext[] = [];

const displayName = (who: string) => `E2EAcc ${who} ${RUN}`;
const username = (who: string) => `E2EAcc${who}${RUN}`;
const providerUser = (who: string) => `e2eacc-${who}-${RUN}`;

test.setTimeout(60_000);

test.beforeAll(async () => {
  await payload.login();
  roomId = await payload.createRoom(ROOM.name, ROOM.slug, ROOM.maxMembers);
  await waitForRooms([ROOM.slug]);
});

test.afterAll(async () => {
  await payload.remove("public-rooms", roomId);
  await payload.removeRunUsers(RUN);
});

test.afterEach(async () => {
  await Promise.all(contexts.splice(0).map((context) => context.close()));
});

async function newPage(browser: Browser): Promise<Page> {
  const context = await browser.newContext({
    locale: "en-US",
    extraHTTPHeaders: {
      "X-Forwarded-For": `10.${crypto.getRandomValues(new Uint8Array(3)).join(".")}`,
    },
  });
  contexts.push(context);
  return context.newPage();
}

async function joinAsGuest(page: Page, name: string) {
  await page.goto("/");
  await page.getByRole("button", { name: `Join ${ROOM.name}` }).click();
  await page.getByRole("textbox", { name: "Nickname" }).fill(name);
  await page.getByRole("checkbox", { name: /18 or older/ }).check();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(
    page.getByRole("log", { name: ROOM.name, exact: true }),
  ).toBeVisible();
}

async function signInWithProvider(page: Page, who: string) {
  await page.getByRole("link", { name: "Continue with Dev sign-in" }).click();
  await page.getByLabel("Who are you?").fill(providerUser(who));
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

const accountsNamed = async (name: string) =>
  (await payload.findUsers(E2E.nicknamePrefix)).filter(
    (user) => user.nickname === name,
  );

test("a guest claims a password account, signs out in-room, and signs back in", async ({
  browser,
}) => {
  const page = await newPage(browser);
  const chatName = displayName("Password");
  const handle = username("Password");
  const password = "PrivateTestPassword42";
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    // Sign-out closes the socket on the server, which can reject a poll already on its way.
    const closedPoll =
      message.location().url.includes("/socket.io/") &&
      message.text().includes("400 (Bad Request)");
    if (message.type() === "error" && !closedPoll) errors.push(message.text());
  });

  await joinAsGuest(page, chatName);
  await page.getByRole("button", { name: `Account menu: ${chatName}` }).click();
  await page
    .getByRole("menuitem", { name: "Your profile", exact: true })
    .click();
  const profile = page.getByRole("dialog", {
    name: "Your profile",
    exact: true,
  });
  await profile
    .getByRole("button", { name: "Claim account", exact: true })
    .click();
  const registration = page.getByRole("dialog", {
    name: "Claim account",
    exact: true,
  });
  await registration.getByLabel("Username", { exact: true }).fill(handle);
  await registration.getByLabel("Password", { exact: true }).fill(password);
  await registration
    .getByLabel("Confirm password", { exact: true })
    .fill(password);
  await registration
    .getByRole("button", { name: "Claim account", exact: true })
    .click();
  await expect(registration).toHaveCount(0);
  const claimedProfile = page.getByRole("dialog", {
    name: chatName,
    exact: true,
  });
  await expect(claimedProfile).toBeVisible();
  await claimedProfile
    .getByRole("button", { name: "Close", exact: true })
    .click();
  await expect(
    page.getByRole("log", { name: ROOM.name, exact: true }),
  ).toBeVisible();

  const [account] = await accountsNamed(handle);
  expect(account).toMatchObject({
    provider: "password",
    nickname: handle,
    displayName: chatName,
  });
  expect(account).not.toHaveProperty("passwordHash");
  expect(
    await page.evaluate(() => localStorage.getItem("chatter.account")),
  ).not.toContain(password);

  // Keep the sign-out action in the connected room; this is the regression boundary.
  await page.getByRole("button", { name: `Account menu: ${chatName}` }).click();
  await page.getByRole("menuitem", { name: "Sign out", exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("chatter.account")))
    .toBeNull();
  await expect(
    page.getByRole("region", { name: "Explore rooms" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  const login = page.getByRole("dialog", { name: "Sign in", exact: true });
  await login.getByLabel("Username or email").fill(handle.toUpperCase());
  await login.getByLabel("Password", { exact: true }).fill(password);
  await login.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(
    page.getByRole("button", { name: `Account menu: ${chatName}` }),
  ).toBeVisible();
  await page.getByRole("button", { name: `Join ${ROOM.name}` }).click();
  await expect(
    page.getByRole("log", { name: ROOM.name, exact: true }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

test("a guest links a provider identity and signs in as the same account elsewhere", async ({
  browser,
}) => {
  const chatName = displayName("Provider");
  const handle = username("Provider");
  const page = await newPage(browser);
  await joinAsGuest(page, chatName);
  await page.getByRole("button", { name: `Account menu: ${chatName}` }).click();
  await page
    .getByRole("menuitem", { name: "Your profile", exact: true })
    .click();
  await page
    .getByRole("dialog", { name: "Your profile" })
    .getByRole("button", { name: "Claim account", exact: true })
    .click();
  await signInWithProvider(page, "provider");
  await expect(page.getByLabel("Display name")).toHaveValue(chatName);
  await expect(page.getByLabel("Username")).toHaveValue(handle);
  await page.getByRole("checkbox", { name: /18 or older/ }).check();
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(
    page.getByRole("log", { name: ROOM.name, exact: true }),
  ).toBeVisible();

  const [created] = await accountsNamed(handle);
  expect(created).toMatchObject({
    nickname: handle,
    displayName: chatName,
    provider: "dev",
    email: `${providerUser("provider")}@dev.test`,
  });

  const elsewhere = await newPage(browser);
  await elsewhere.goto("/");
  await elsewhere.getByRole("button", { name: `Join ${ROOM.name}` }).click();
  await signInWithProvider(elsewhere, "provider");
  await expect(
    elsewhere.getByRole("log", { name: ROOM.name, exact: true }),
  ).toBeVisible();
  await expect(
    elsewhere.getByRole("button", { name: `Account menu: ${chatName}` }),
  ).toBeVisible();
  expect(await accountsNamed(handle)).toHaveLength(1);
  expect((await accountsNamed(handle))[0]?.id).toBe(created?.id);
});

test("a new provider account chooses an identity and deletion frees its name", async ({
  browser,
}) => {
  const chatName = displayName("Create");
  const handle = username("Create");
  const page = await newPage(browser);
  await page.goto("/");
  await page.getByRole("button", { name: `Join ${ROOM.name}` }).click();
  await signInWithProvider(page, "create");
  await expect(
    page.getByRole("heading", { name: "Create your account" }),
  ).toBeVisible();
  await page.getByLabel("Username").fill(handle);
  await page.getByLabel("Display name").fill(chatName);
  await page.getByRole("checkbox", { name: /18 or older/ }).check();
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(
    page.getByRole("log", { name: ROOM.name, exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: `Account menu: ${chatName}` }),
  ).toBeVisible();
  expect(await accountsNamed(handle)).toEqual([
    expect.objectContaining({ nickname: handle, displayName: chatName }),
  ]);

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
});
