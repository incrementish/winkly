import { expect, test, type Page, type Route } from "@playwright/test";

const member = {
  token: "member-token",
  provider: "password",
  hasPassword: true,
  profile: { nickname: "Alice", username: "alice", avatar: "other" },
  expiresAt: Date.now() + 86_400_000,
};

let persistent: "member" | "moderator" | null = null;

async function reply(route: Route, body: unknown, status = 200) {
  await route.fulfill({
    status: route.request().method() === "OPTIONS" ? 204 : status,
    headers: {
      "access-control-allow-origin": route.request().headers().origin ?? "*",
      "access-control-allow-credentials": "true",
      "access-control-allow-methods": "GET, POST, OPTIONS",
      "access-control-allow-headers": "authorization, content-type",
    },
    json: body,
  });
}

async function socketServer(
  page: Page,
  onGuest?: (guest: unknown) => void,
  onClaim?: (claim: unknown) => void,
) {
  const connections = new Map<
    string,
    { packets: string[]; poll?: (packet: string) => void; nickname?: string }
  >();
  await page.route("**/socket.io/**", async (route) => {
    const request = route.request();
    const id = new URL(request.url()).searchParams.get("sid");
    const headers = {
      "access-control-allow-origin": request.headers().origin ?? "*",
      "access-control-allow-credentials": "true",
      "access-control-allow-methods": "GET, POST, OPTIONS",
      "access-control-allow-headers": "content-type",
      "content-type": "text/plain; charset=UTF-8",
    };
    if (request.method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers });
      return;
    }
    if (!id) {
      const sid = crypto.randomUUID();
      connections.set(sid, { packets: [] });
      await route.fulfill({
        headers,
        body: `0${JSON.stringify({
          sid,
          upgrades: [],
          pingInterval: 1_000_000,
          pingTimeout: 1_000_000,
          maxPayload: 1_000_000,
        })}`,
      });
      return;
    }
    const connection = connections.get(id);
    if (!connection) throw new Error(`Unknown polling connection ${id}`);
    const enqueue = (packet: string) => {
      if (connection.poll) {
        const resolve = connection.poll;
        connection.poll = undefined;
        resolve(packet);
      } else connection.packets.push(packet);
    };
    if (request.method() === "POST") {
      for (const packet of (request.postData() ?? "").split("\x1e")) {
        if (packet.startsWith("40/lobby,")) {
          enqueue(`40/lobby,${JSON.stringify({ sid: id })}`);
        } else if (packet.startsWith("40")) {
          const auth = JSON.parse(packet.slice(2)) as {
            token?: string;
            nickname?: string;
          };
          if (!auth.token) onGuest?.(auth);
          const nickname = auth.token === "staff-token" ? "Moderator" : "Alice";
          connection.nickname = auth.nickname ?? nickname;
          enqueue(
            `40${JSON.stringify({ sid: id })}\x1e42${JSON.stringify([
              "session",
              {
                guestId: id,
                nickname: connection.nickname,
                role: auth.token
                  ? auth.token === "staff-token"
                    ? "moderator"
                    : "member"
                  : "guest",
                avatar: "other",
                resumeSecret: "test-resume-secret",
              },
            ])}`,
          );
        } else {
          const match = /^42(\d+)(\[.*\])$/.exec(packet);
          if (!match) continue;
          const [event, input] = JSON.parse(match[2]) as [
            string,
            { slug?: string },
          ];
          if (event === "account:claim") {
            onClaim?.(input);
            enqueue(
              `43${match[1]}${JSON.stringify([{ ok: true, account: member }])}`,
            );
          } else if (event === "room:join") {
            enqueue(
              `42${JSON.stringify(["room:joining", { roomSlug: input.slug }])}`,
            );
            enqueue(
              `42${JSON.stringify([
                "room:presence",
                {
                  roomSlug: input.slug,
                  members: [
                    {
                      guestId: id,
                      nickname: connection.nickname,
                      role: "guest",
                      avatar: "other",
                    },
                  ],
                },
              ])}`,
            );
            enqueue(`43${match[1]}[{"ok":true}]`);
          } else if (event === "dm:watch")
            enqueue(`43${match[1]}[{"ok":true}]`);
          else throw new Error(`Unexpected auth-fixture command ${event}`);
        }
      }
      await route.fulfill({ headers, body: "ok" });
    } else {
      const body =
        connection.packets.shift() ??
        (await new Promise<string>((resolve) => {
          connection.poll = resolve;
        }));
      await route.fulfill({ headers, body });
    }
  });
}

async function server(page: Page) {
  await socketServer(page);
  const session = () =>
    persistent === "moderator"
      ? {
          kind: "moderator",
          name: "Moderator",
          nickname: "Moderator",
          token: "staff-token",
          expiresAt: member.expiresAt,
        }
      : { kind: "member", ...member };
  await page.route("**/session/start", (route) => {
    const authorization = route.request().headers().authorization;
    if (authorization === "Bearer staff-token") persistent = "moderator";
    else if (authorization === "Bearer member-token") persistent = "member";
    else return reply(route, { error: "invalid_token" }, 401);
    return reply(route, session());
  });
  await page.route("**/session/renew", (route) =>
    persistent
      ? reply(route, session())
      : reply(route, { error: "invalid_token" }, 401),
  );
  await page.route("**/session/end", (route) => {
    persistent = null;
    return reply(route, { ok: true });
  });
  await page.route("**/rooms", (route) =>
    reply(route, [
      { id: 1, name: "General", slug: "general", maxMembers: 100, members: 0 },
    ]),
  );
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
  persistent = null;
  await server(page);
});

test("password accounts survive reload and sign out", async ({ page }) => {
  await page.goto("/");
  await login(page, "alice");
  await expect(
    page.getByRole("dialog", { name: "Sign in", exact: true }),
  ).not.toBeVisible();
  await expect(
    page.getByRole("button", { name: "Account menu: Alice", exact: true }),
  ).toBeVisible();
  await expect(page).toHaveURL("/");
  await page.reload();
  await page.getByRole("button", { name: "Account menu: Alice" }).click();
  await page.getByRole("menuitem", { name: "Sign out", exact: true }).click();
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
  await expect(
    page.getByRole("dialog", { name: "Sign in", exact: true }),
  ).not.toBeVisible();
  await expect(
    page.getByRole("button", { name: "Account menu: Moderator", exact: true }),
  ).toBeVisible();
  await expect(page).toHaveURL("/");
  await page.reload();
  await page.getByRole("button", { name: "Account menu: Moderator" }).click();
  await page.getByRole("menuitem", { name: "Sign out", exact: true }).click();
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
  await expect(
    page.getByRole("dialog", { name: "Sign in", exact: true }),
  ).not.toBeVisible();
  await expect(
    page.getByRole("button", { name: "Account menu: Alice", exact: true }),
  ).toBeVisible();
  const other = await context.newPage();
  await server(other);
  await other.goto("/");
  await expect(
    other.getByRole("button", { name: "Account menu: Alice", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Account menu: Alice" }).click();
  await page.getByRole("menuitem", { name: "Sign out", exact: true }).click();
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
  await expect(
    page.getByRole("button", { name: "Account menu: Alice", exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Account menu: Alice", exact: true }),
  ).toBeVisible();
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
  await expect(
    page.getByRole("button", { name: "Account menu: Alice", exact: true }),
  ).toBeVisible();
  expect(registration).toMatchObject({
    ticket: "test-ticket",
    username: "Alice",
    nickname: "Alice",
  });
});

test("invalid saved accounts are signed out", async ({ page }) => {
  await page.route("**/session/start", (route) =>
    reply(route, { error: "invalid_token" }, 401),
  );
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
  let claim: unknown;
  let guest: unknown;
  await socketServer(
    page,
    (value) => {
      guest = value;
    },
    (value) => {
      claim = value;
    },
  );

  await page.goto("/");
  await page.getByRole("button", { name: /^Join General\b/ }).click();
  await page
    .getByRole("textbox", { name: "Nickname", exact: true })
    .fill("Alice");
  await page.getByRole("checkbox", { name: /18 or older/ }).check();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(
    page.getByRole("log", { name: "General", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Account menu: Alice" }).click();
  await page
    .getByRole("menuitem", { name: "Claim account", exact: true })
    .click();
  const dialog = page.getByRole("dialog", {
    name: "Claim account",
    exact: true,
  });
  await dialog.getByLabel("Username", { exact: true }).fill("alice");
  await dialog.getByLabel("Password", { exact: true }).fill("Password1");
  await dialog.getByLabel("Confirm password").fill("Password1");
  await dialog
    .getByRole("button", { name: "Claim account", exact: true })
    .click();
  await expect(dialog).not.toBeVisible();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Close", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Account menu: Alice", exact: true }),
  ).toBeVisible();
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
  await expect(page).toHaveURL("/rooms/general");
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Account menu: Alice", exact: true }),
  ).toBeVisible();
});
