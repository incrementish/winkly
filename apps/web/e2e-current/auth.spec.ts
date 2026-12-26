import { expect, test, type Page, type Route } from "@playwright/test";

const member = {
  token: "member-token",
  provider: "password",
  hasPassword: true,
  profile: { nickname: "Alice", username: "alice", avatar: "other" },
  expiresAt: Date.now() + 86_400_000,
};

async function reply(route: Route, body: unknown, status = 200) {
  await route.fulfill({
    status: route.request().method() === "OPTIONS" ? 204 : status,
    headers: {
      "access-control-allow-origin": "*",
      "access-control-allow-methods": "GET, POST, OPTIONS",
      "access-control-allow-headers": "authorization, content-type",
    },
    json: body,
  });
}

async function server(page: Page) {
  await page.route("**/auth/providers", (route) =>
    reply(route, { providers: ["google"], turnstileSiteKey: null }),
  );
  await page.route("**/auth/password/login", (route) => reply(route, member));
  await page.route("**/moderator/login", (route) =>
    reply(route, { token: "staff-token", name: "Moderator" }),
  );
  await page.route("**/me/staff", (route) =>
    reply(route, { name: "Moderator", admin: false }),
  );
  await page.route("**/me", (route) => reply(route, member));
  await page.route("**/legal", (route) =>
    reply(route, {
      version: "test",
      contactEmail: "contact@example.test",
      locales: {
        en: {
          terms: {
            title: "Terms",
            updated: "Today",
            sections: [{ heading: "Terms", paragraphs: [], items: [] }],
          },
          privacy: {
            title: "Privacy",
            updated: "Today",
            sections: [{ heading: "Privacy", paragraphs: [], items: [] }],
          },
        },
      },
    }),
  );
}

async function login(page: Page, username: string) {
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Username or email").fill(username);
  await dialog.getByLabel("Password", { exact: true }).fill("Password1");
  await dialog.getByRole("button", { name: "Sign in", exact: true }).click();
}

test.beforeEach(async ({ page }) => {
  await server(page);
});

test("password accounts survive reload and sign out", async ({ page }) => {
  await page.goto("/");
  await login(page, "alice");
  await expect(page.getByRole("button", { name: "Profile" })).toHaveText("A");
  await page.reload();
  await expect(page.getByRole("button", { name: "Profile" })).toHaveText("A");
  await page.getByRole("button", { name: "Profile" }).click();
  await page.getByRole("menuitem", { name: "Log out" }).click();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Sign in", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => localStorage.getItem("chatter.account")),
  ).toBeNull();
});

test("staff password sessions survive reload and sign out", async ({
  page,
}) => {
  await page.goto("/");
  await login(page, "staff@example.test");
  await expect(page.getByRole("button", { name: "Profile" })).toHaveText("M");
  await page.reload();
  await expect(page.getByRole("button", { name: "Profile" })).toHaveText("M");
  await page.getByRole("button", { name: "Profile" }).click();
  await page.getByRole("menuitem", { name: "Log out" }).click();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Sign in", exact: true }),
  ).toBeVisible();
});

test("signing out in another tab clears the active session", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await login(page, "alice");
  await expect(page.getByRole("button", { name: "Profile" })).toHaveText("A");
  const other = await context.newPage();
  await server(other);
  await other.goto("/");
  await expect(other.getByRole("button", { name: "Profile" })).toHaveText("A");
  await page.getByRole("button", { name: "Profile" }).click();
  await page.getByRole("menuitem", { name: "Log out" }).click();
  await expect(
    other.getByRole("button", { name: "Sign in", exact: true }),
  ).toBeVisible();
});

test("rejected credentials do not sign in", async ({ page }) => {
  await page.route("**/auth/password/login", (route) =>
    reply(route, { error: "invalid_credentials" }, 401),
  );
  await page.goto("/");
  await login(page, "alice");
  await expect(page.getByRole("alert")).toContainText(
    "Wrong username, email or password.",
  );
  expect(
    await page.evaluate(() => localStorage.getItem("chatter.account")),
  ).toBeNull();
});

test("provider callbacks restore the account and remove the token from the URL", async ({
  page,
}) => {
  await page.goto("/auth/callback#token=member-token&return=%2F");
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("button", { name: "Profile" })).toHaveText("A");
  await page.reload();
  await expect(page.getByRole("button", { name: "Profile" })).toHaveText("A");
});

test("new provider users can finish registration", async ({ page }) => {
  let registration: unknown;
  await page.route("**/auth/register", (route) => {
    registration = route.request().postDataJSON();
    return reply(route, { ...member, provider: "google" });
  });
  await page.goto(
    "/auth/callback#ticket=test-ticket&provider=google&name=Alice&return=%2F",
  );
  await expect(page).toHaveURL("/auth/callback");
  await expect(
    page.getByRole("heading", { name: "Create your account" }),
  ).toBeVisible();
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("button", { name: "Profile" })).toHaveText("A");
  expect(registration).toMatchObject({
    ticket: "test-ticket",
    username: "Alice",
    nickname: "Alice",
  });
});

test("invalid saved accounts are signed out", async ({ page }) => {
  await page.route("**/me", (route) =>
    reply(route, { error: "invalid_token" }, 401),
  );
  await page.goto("/");
  await page.evaluate(
    (account) => {
      localStorage.setItem("chatter.account", JSON.stringify(account));
    },
    {
      token: member.token,
      provider: member.provider,
      nickname: member.profile.nickname,
      expiresAt: member.expiresAt,
    },
  );
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Sign in", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => localStorage.getItem("chatter.account")),
  ).toBeNull();
});

test("password registration uses the guest claim protocol", async ({
  page,
}) => {
  let opened = false;
  let resolvePoll: ((packet: string) => void) | undefined;
  const packets: string[] = [];
  let claim: unknown;
  let guest: unknown;
  const enqueue = (packet: string) => {
    if (resolvePoll) {
      const resolve = resolvePoll;
      resolvePoll = undefined;
      resolve(packet);
    } else packets.push(packet);
  };
  await page.route("**/socket.io/**", async (route) => {
    const request = route.request();
    const headers = {
      "access-control-allow-origin": "*",
      "access-control-allow-methods": "GET, POST, OPTIONS",
      "access-control-allow-headers": "content-type",
      "content-type": "text/plain; charset=UTF-8",
    };
    if (request.method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers });
    } else if (request.method() === "POST") {
      const body = request.postData() ?? "";
      if (body.startsWith("40")) {
        guest = JSON.parse(body.slice(2));
        enqueue(
          '40{"sid":"socket"}\x1e42["session",{"guestId":"guest","nickname":"Alice","role":"guest"}]',
        );
      } else {
        const match = /^42(\d+)(\[.*\])$/.exec(body);
        if (match) {
          const [event, input] = JSON.parse(match[2]) as [string, unknown];
          if (event === "account:claim") {
            claim = input;
            enqueue(
              `43${match[1]}${JSON.stringify([{ ok: true, account: member }])}`,
            );
          }
        }
      }
      await route.fulfill({ status: 200, headers, body: "ok" });
    } else {
      const body = !opened
        ? '0{"sid":"engine","upgrades":[],"pingInterval":25000,"pingTimeout":20000,"maxPayload":1000000}'
        : (packets.shift() ??
          (await new Promise<string>((resolve) => {
            resolvePoll = resolve;
          })));
      opened = true;
      await route.fulfill({ status: 200, headers, body });
    }
  });

  await page.goto("/");
  await page.getByRole("button", { name: "Sign up", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Display name").fill("Alice");
  await dialog.getByLabel("Username", { exact: true }).fill("alice");
  await dialog.getByLabel("Password", { exact: true }).fill("Password1");
  await dialog.getByLabel("Confirm password").fill("Password1");
  await dialog.getByRole("checkbox").check();
  await dialog.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("button", { name: "Profile" })).toHaveText("A");
  expect(guest).toMatchObject({
    nickname: "Alice",
    picture: expect.stringMatching(
      /^(lorelei|pixel-art|critters|thumbs):[a-z0-9]{10}$/,
    ),
  });
  expect(claim).toEqual({
    username: "alice",
    password: "Password1",
    confirmation: "Password1",
  });
  await page.reload();
  await expect(page.getByRole("button", { name: "Profile" })).toHaveText("A");
});
