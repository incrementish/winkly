import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from "vitest";

import { loadAccount, saveAccount } from "./account";
import { loadSession, saveSession } from "./session";
import { ROOMS, joinRoom, setup } from "./test/app";
import { makeFakeServer } from "./test/fakeSocket";
import { ageFromBirthDate } from "./profile";
import { trackInputMode } from "./inputMode";
const BIRTH_DATE = `${new Date().getUTCFullYear() - 29}-01-01`;

const ACCOUNT = {
  token: "member-abc",
  provider: "google",
  nickname: "Alice",
  username: "alice_w",
  picture: "lorelei:abc12345",
  avatar: "female" as const,
  expiresAt: Date.now() + 30 * 86_400_000,
};

const accountSession = (token = "member-abc") => ({
  token,
  provider: "google",
  profile: {
    nickname: "Alice",
    username: "alice_w",
    picture: "lorelei:abc12345",
    avatar: "female",
  },
  expiresAt: ACCOUNT.expiresAt,
});

type Answer = { status?: number; body: unknown };

// The chat-server as these tests need it: the rooms, which providers are on, and the account's own routes.
function stubBackend(
  options: {
    providers?: string[];
    me?: () => Answer;
    remove?: () => Answer;
    update?: (changes: Record<string, unknown>) => Answer;
    login?: (credentials: Record<string, unknown>) => Answer;
    renew?: () => Answer;
  } = {},
) {
  const fetchImage = globalThis.fetch;
  let account: unknown = accountSession();
  let sessionActive = false;
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    if (url.startsWith("data:")) return fetchImage(url, init);
    const path = new URL(url).pathname;
    const method = init?.method ?? "GET";
    const answer = (value: Answer) =>
      Response.json(value.body, { status: value.status ?? 200 });

    if (path === "/rooms") return Response.json(ROOMS);
    if (path === "/auth/providers") {
      return Response.json({ providers: options.providers ?? [] });
    }
    if (path === "/me/providers") {
      return Response.json({ providers: ["google"], canDisconnect: false });
    }
    if (path === "/members") {
      const command = JSON.parse(String(init?.body)) as { action: string };
      if (command.action === "unread")
        return Response.json({ kind: "unread", count: 0, now: Date.now() });
      if (command.action === "gallery")
        return Response.json({
          kind: "gallery",
          images: [],
          revision: null,
          now: Date.now(),
        });
      if (command.action === "profile" || command.action === "save-profile")
        return Response.json({
          kind: "profile",
          now: Date.now(),
          profile: {
            id: `m-${"a".repeat(32)}`,
            nickname: "Alice",
            avatar: "female",
            picture: ACCOUNT.picture,
            age: null,
            bio: "",
            interests: [],
            languages: [],
            cityRegion: "",
            owner: true,
            blocked: false,
            canReopen: false,
            pendingIntroduction: null,
            favorite: false,
            favoritable: false,
            contact: "none",
          },
        });
    }
    if (path === "/auth/password/login") {
      const result = options.login?.(JSON.parse(String(init?.body))) ?? {
        body: accountSession(),
      };
      if ((result.status ?? 200) === 200) account = result.body;
      return answer(result);
    }
    if (path === "/api/session/start" && method === "POST") {
      const result = options.me?.() ?? { body: account };
      if ((result.status ?? 200) !== 200) return answer(result);
      if (typeof result.body !== "object" || result.body === null)
        throw new Error("Invalid account fixture");
      account = result.body;
      sessionActive = true;
      return answer({ body: { kind: "member", ...result.body } });
    }
    if (path === "/api/session/renew" && method === "POST") {
      if (!sessionActive)
        return answer({ status: 401, body: { error: "invalid_token" } });
      const result = options.renew?.() ?? { body: account };
      if ((result.status ?? 200) !== 200) return answer(result);
      if (typeof result.body !== "object" || result.body === null)
        throw new Error("Invalid account fixture");
      return answer({ body: { kind: "member", ...result.body } });
    }
    if (path === "/api/session/end" && method === "POST") {
      sessionActive = false;
      return answer({ body: { ok: true } });
    }
    if (path === "/me" && method === "GET") {
      return answer(options.me?.() ?? { body: accountSession() });
    }
    if (path === "/me" && method === "DELETE") {
      return answer(options.remove?.() ?? { body: { ok: true } });
    }
    if (path === "/me" && method === "PATCH") {
      const changes = JSON.parse(String(init?.body)) as Record<string, unknown>;

      return answer(
        options.update?.(changes) ?? {
          body: {
            profile: {
              ...accountSession().profile,
              ...changes,
              ...(changes.birthDate
                ? { age: ageFromBirthDate(changes.birthDate) }
                : {}),
            },
          },
        },
      );
    }

    return Response.json({}, { status: 404 });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const callsTo = (fetchMock: ReturnType<typeof stubBackend>, path: string) =>
  fetchMock.mock.calls.filter(([url]) => new URL(url).pathname === path);

beforeEach(() => {
  window.history.replaceState(null, "", "/");
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("signing in from the lobby", () => {
  it("recovers provider options when About-page sign-in encounters a transient configuration failure", async () => {
    const backend = stubBackend({ providers: ["google", "discord"] });
    let providerAttempts = 0;
    vi.stubGlobal("fetch", (url: string, init?: RequestInit) => {
      if (new URL(url).pathname === "/auth/providers") {
        providerAttempts += 1;
        if (providerAttempts === 1)
          return Promise.resolve(new Response(null, { status: 503 }));
      }
      return backend(url, init);
    });
    window.history.replaceState(null, "", "/about");
    const { user } = setup();
    for (let opening = 0; opening < 2; opening += 1) {
      await user.click(screen.getByRole("button", { name: "Sign in" }));
      const dialog = within(
        await screen.findByRole("dialog", { name: "Sign in" }),
      );
      expect(
        await dialog.findByRole("link", { name: "Continue with Google" }),
      ).toHaveAttribute("href", expect.stringContaining("return=%2Fabout"));
      expect(
        dialog.getByRole("link", { name: "Continue with Discord" }),
      ).toBeVisible();
      await user.click(dialog.getByRole("button", { name: "Close" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    }
    expect(providerAttempts).toBe(2);
  });

  it("shows the saved member menu before session restoration finishes", () => {
    stubBackend();
    saveAccount(ACCOUNT);
    saveSession({
      nickname: ACCOUNT.nickname,
      avatar: ACCOUNT.avatar,
      picture: ACCOUNT.picture,
    });
    setup();

    expect(
      screen.getByRole("button", { name: "Account menu: Alice" }),
    ).toBeVisible();
    expect(screen.queryByRole("button", { name: "Settings" })).toBeNull();
  });

  it.each([
    { nickname: "Returning guest", avatar: "female" as const },
    { nickname: "Returning staff", token: "moderator-token" },
  ])(
    "does not expose guest header controls while restoring $nickname",
    (saved) => {
      stubBackend();
      saveSession(saved);
      setup();

      const header = within(screen.getByRole("banner", { name: "Winkly" }));
      expect(header.queryByRole("button", { name: "Settings" })).toBeNull();
      expect(header.queryByRole("button", { name: "Sign in" })).toBeNull();
    },
  );

  it.each([true, false])(
    "offers local account sign-in from joining with providers enabled: %s",
    async (enabled) => {
      stubBackend({
        providers: enabled ? ["google"] : [],
        login: () => ({ body: { ...accountSession(), provider: "password" } }),
      });
      const { user, server } = setup();
      await user.click(
        await screen.findByRole("button", { name: /^Join General/ }),
      );
      const joinElement = await screen.findByRole("dialog", {
        name: "Join the chat",
      });
      const join = within(joinElement);
      await user.type(join.getByLabelText("Nickname"), "Guest Draft");
      expect(
        join.getByRole("button", { name: "Continue with Local" }),
      ).toHaveAttribute("title", "Local");
      await user.click(
        join.getByRole("button", { name: "Continue with Local" }),
      );
      let login = within(
        await screen.findByRole("dialog", { name: "Sign in" }),
      );
      expect(screen.getByRole("dialog", { name: "Sign in" })).toBe(joinElement);
      expect(
        screen.queryByRole("dialog", { name: "Join the chat" }),
      ).toBeNull();
      expect(login.getByLabelText("Username or email")).toBeVisible();
      if (enabled) {
        expect(
          await login.findByRole("link", { name: "Continue with Google" }),
        ).toHaveAttribute(
          "href",
          expect.stringContaining("return=%2Frooms%2Fgeneral"),
        );
        expect(login.getByText("or", { exact: true })).toBeVisible();
      } else {
        expect(login.queryByRole("link", { name: /Continue with/ })).toBeNull();
        expect(login.queryByText("or", { exact: true })).toBeNull();
      }
      await user.click(login.getByRole("button", { name: "Close" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      expect(
        screen.queryByRole("dialog", { name: "Join the chat" }),
      ).toBeNull();
      await user.click(screen.getByRole("button", { name: /^Join General/ }));
      const restored = within(
        await screen.findByRole("dialog", { name: "Join the chat" }),
      );
      expect(restored.getByLabelText("Nickname")).toHaveValue("Guest Draft");
      await user.click(
        restored.getByRole("button", { name: "Continue with Local" }),
      );
      login = within(await screen.findByRole("dialog", { name: "Sign in" }));
      await user.type(login.getByLabelText("Username or email"), "alice_w");
      await user.type(login.getByLabelText("Password"), "PrivatePassword123");
      await user.click(login.getByRole("button", { name: "Sign in" }));
      await screen.findByRole("log", { name: "General" });
      expect(server.latest.emittedEvents("room:join")).toContainEqual({
        slug: "general",
        includeActivity: true,
      });
      expect(loadAccount()).toMatchObject({
        nickname: "Alice",
        provider: "password",
      });
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    },
  );

  it("offers password and provider claiming together beside profile editing", async () => {
    stubBackend({ providers: ["google"] });
    const { user } = setup();
    await joinRoom(user);
    await user.click(
      await screen.findByRole("button", { name: "Account menu: Alice" }),
    );
    await user.click(
      await screen.findByRole("menuitem", { name: "Your profile" }),
    );
    const profileElement = await screen.findByRole("dialog", {
      name: "Your profile",
    });
    let dialog = within(profileElement);
    expect(dialog.getByText("Guest", { exact: true })).toBeVisible();
    expect(dialog.queryByLabelText("Password")).toBeNull();
    expect(dialog.queryByRole("link", { name: /Continue with/ })).toBeNull();
    expect(dialog.queryByRole("button", { name: "Sign out" })).toBeNull();
    const claim = dialog.getByRole("button", { name: "Claim account" });
    expect(claim.parentElement).toBe(
      dialog.getByRole("button", { name: "Edit profile" }).parentElement,
    );
    await user.click(claim);
    dialog = within(
      await screen.findByRole("dialog", { name: "Claim account" }),
    );
    expect(screen.getByRole("dialog", { name: "Claim account" })).toBe(
      profileElement,
    );
    expect(
      await dialog.findByRole("link", { name: "Continue with Google" }),
    ).toBeVisible();
    const provider = dialog.getByRole("link", { name: "Continue with Google" });
    const divider = dialog.getByText("or", { exact: true });
    expect(
      provider.compareDocumentPosition(divider) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      divider.compareDocumentPosition(dialog.getByLabelText("Username")) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(dialog.queryByText(/continue with an account/i)).toBeNull();
    expect(dialog.getByLabelText("Password")).toBeVisible();
    expect(dialog.getByLabelText("Username")).toHaveValue("");
    expect(dialog.getByLabelText("Username")).toHaveAttribute(
      "placeholder",
      "Alice",
    );
    expect(dialog.getByLabelText("Confirm password")).toBeVisible();
    expect(dialog.queryByRole("button", { name: "Use a password" })).toBeNull();
    expect(dialog.queryByRole("button", { name: "Back" })).toBeNull();
    await user.click(dialog.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(
      screen.getByRole("button", { name: "Account menu: Alice" }),
    ).toBeVisible();
    expect(loadAccount()).toBeNull();
  });

  it.each([true, false])(
    "separates sign-in methods only when providers are enabled (%s)",
    async (enabled) => {
      stubBackend({ providers: enabled ? ["google"] : [] });
      const { user } = setup();
      await user.click(await screen.findByRole("button", { name: "Sign in" }));
      const dialog = within(
        await screen.findByRole("dialog", { name: "Sign in" }),
      );
      if (enabled) {
        const provider = await dialog.findByRole("link", {
          name: "Continue with Google",
        });
        const divider = dialog.getByText("or", { exact: true });
        expect(
          provider.compareDocumentPosition(divider) &
            Node.DOCUMENT_POSITION_FOLLOWING,
        ).toBeTruthy();
        expect(
          divider.compareDocumentPosition(
            dialog.getByLabelText("Username or email"),
          ) & Node.DOCUMENT_POSITION_FOLLOWING,
        ).toBeTruthy();
      } else {
        expect(
          dialog.queryByRole("link", { name: /Continue with/ }),
        ).toBeNull();
        expect(dialog.queryByText("or", { exact: true })).toBeNull();
      }
      expect(dialog.queryByText("Continue with an account")).toBeNull();
      expect(dialog.getByLabelText("Password")).toBeVisible();
    },
  );

  it("treats a guest as an active identity and offers account sign-in only in their menu", async () => {
    stubBackend();
    const { user } = setup();
    await joinRoom(user);
    const header = within(screen.getByRole("banner", { name: "Winkly" }));
    expect(header.queryByRole("button", { name: "Sign in" })).toBeNull();
    await user.click(
      header.getByRole("button", { name: "Account menu: Alice" }),
    );
    expect(
      await screen.findByRole("menuitem", { name: "Claim account" }),
    ).toBeVisible();
    expect(
      screen.getByRole("menuitem", { name: "End guest session" }),
    ).toBeVisible();
    expect(screen.queryByRole("menuitem", { name: "Sign out" })).toBeNull();
    await user.click(
      screen.getByRole("menuitem", { name: "Sign in to an existing account" }),
    );
    expect(
      await screen.findByRole("dialog", { name: "Sign in" }),
    ).toBeVisible();
  });

  it("offers sign-in in the header and still permits guest entry", async () => {
    stubBackend({ providers: ["google"] });
    const { user } = setup();
    await screen.findByRole("button", { name: /^Join General/ });

    expect(
      within(screen.getByRole("banner", { name: "Winkly" })).getByRole(
        "button",
        {
          name: "Sign in",
        },
      ),
    ).toBeVisible();

    await user.click(screen.getByRole("button", { name: /^Join General/ }));

    expect(
      await within(await screen.findByRole("dialog")).findByRole("link", {
        name: "Continue with Google",
      }),
    ).toBeInTheDocument();
  });
  it("is offered to a guest who is asked for a nickname, with the room to come back to", async () => {
    stubBackend({ providers: ["google", "discord"] });
    const { user } = setup();

    await user.click(
      await screen.findByRole("button", { name: /^Join General/ }),
    );

    const dialog = within(await screen.findByRole("dialog"));
    for (const name of ["Google", "Discord"]) {
      expect(
        await dialog.findByRole("link", { name: `Continue with ${name}` }),
      ).toHaveAttribute(
        "href",
        expect.stringContaining("return=%2Frooms%2Fgeneral"),
      );
    }
  });

  it("is offered to a guest in a room, from their profile", async () => {
    stubBackend({ providers: ["google"] });
    const { user } = setup();
    await joinRoom(user);

    await user.click(
      await screen.findByRole("button", { name: "Account menu: Alice" }),
    );
    await user.click(
      await screen.findByRole("menuitem", { name: "Your profile" }),
    );

    const dialog = within(await screen.findByRole("dialog"));
    expect(dialog.queryByRole("link", { name: /Continue with/ })).toBeNull();
    await user.click(dialog.getByRole("button", { name: "Claim account" }));
    const creation = within(
      await screen.findByRole("dialog", { name: "Claim account" }),
    );
    expect(
      await creation.findByRole("link", { name: "Continue with Google" }),
    ).toHaveAttribute(
      "href",
      expect.stringContaining("return=%2Frooms%2Fgeneral"),
    );
    await user.click(creation.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await user.click(
      screen.getByRole("button", { name: "Account menu: Alice" }),
    );
    await user.click(
      await screen.findByRole("menuitem", { name: "Your profile" }),
    );
    const profile = within(
      await screen.findByRole("dialog", { name: "Your profile" }),
    );
    // A guest chooses a picture too, like an account, once they ask to change their profile.
    await user.click(profile.getByRole("button", { name: "Edit profile" }));
    expect(profile.getByRole("group", { name: "Avatar" })).toBeInTheDocument();
  });

  it("ends a guest session from the menu, forgetting the identity and leaving the room", async () => {
    stubBackend({ providers: ["google"] });
    const { user, server } = setup();
    await joinRoom(user);
    await user.click(
      await screen.findByRole("button", { name: "Account menu: Alice" }),
    );
    await user.click(
      await screen.findByRole("menuitem", { name: "End guest session" }),
    );

    expect(
      await screen.findByRole("region", { name: "Explore rooms" }),
    ).toBeInTheDocument();
    expect(loadSession()).toBeNull();
    expect(server.latest.disconnected).toBe(true);
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: /^Account menu:/ }),
      ).toBeNull(),
    );
    expect(screen.queryByRole("button", { name: /^Account menu:/ })).toBeNull();
  });
});

describe("password sign-in and claiming", () => {
  it("offers providers in the same sign-in dialog", async () => {
    stubBackend({ providers: ["google", "discord"] });
    const { user } = setup();
    await user.click(await screen.findByRole("button", { name: "Sign in" }));
    const dialog = within(
      await screen.findByRole("dialog", { name: "Sign in" }),
    );
    expect(
      await dialog.findByRole("link", { name: "Continue with Google" }),
    ).toHaveAttribute("href", expect.stringContaining("/auth/google/start"));
    expect(
      await dialog.findByRole("link", { name: "Continue with Discord" }),
    ).toBeVisible();
    expect(dialog.getByLabelText("Username or email")).toBeVisible();
  });

  it("signs a member in by username and hides the header sign-in", async () => {
    const login = vi.fn(() => ({
      body: { ...accountSession(), provider: "password" },
    }));
    stubBackend({ login });
    const { user } = setup();
    await user.click(await screen.findByRole("button", { name: "Sign in" }));
    const dialog = within(await screen.findByRole("dialog"));
    await user.type(dialog.getByLabelText("Username or email"), "alice_w");
    await user.type(
      dialog.getByLabelText("Password"),
      "a private long password",
    );
    await user.click(dialog.getByRole("button", { name: "Sign in" }));
    expect(
      await screen.findByRole("button", { name: "Account menu: Alice" }),
    ).toBeVisible();
    expect(login).toHaveBeenCalledWith({
      username: "alice_w",
      password: "a private long password",
    });
    expect(loadAccount()?.provider).toBe("password");
    expect(screen.queryByRole("button", { name: "Sign in" })).toBeNull();
  });

  it("requires matching passwords before submitting a guest claim", async () => {
    stubBackend();
    const { user, server } = setup();
    await joinRoom(user);
    await user.click(
      await screen.findByRole("button", { name: "Account menu: Alice" }),
    );
    await user.click(
      await screen.findByRole("menuitem", { name: "Your profile" }),
    );
    await user.click(
      within(await screen.findByRole("dialog")).getByRole("button", {
        name: "Claim account",
      }),
    );
    const dialog = within(
      await screen.findByRole("dialog", { name: "Claim account" }),
    );
    await waitFor(() =>
      expect(dialog.getByLabelText("Password")).toHaveFocus(),
    );
    await user.type(dialog.getByLabelText("Username"), "Alice");
    await user.type(
      dialog.getByLabelText("Password"),
      "A private long password 1",
    );
    expect(dialog.getByLabelText("Password")).toHaveValue(
      "A private long password 1",
    );
    await user.type(
      dialog.getByLabelText("Confirm password"),
      "another password",
    );
    await user.click(dialog.getByRole("button", { name: "Claim account" }));
    expect(await dialog.findByRole("alert")).toHaveTextContent(
      "The passwords do not match",
    );
    expect(server.latest.emittedEvents("account:claim")).toEqual([]);
    expect(loadAccount()).toBeNull();
  });

  it("converts a guest in place, remembers their account, and never stores the password", async () => {
    stubBackend({
      me: () => ({ body: { ...accountSession(), provider: "password" } }),
    });
    const { user, server } = setup();
    await joinRoom(user);
    const guest = server.latest;
    guest.acks["account:claim"] = () => ({
      ok: true,
      account: { ...accountSession(), provider: "password" },
    });
    await user.click(
      await screen.findByRole("button", { name: "Account menu: Alice" }),
    );
    await user.click(
      await screen.findByRole("menuitem", { name: "Claim account" }),
    );
    const dialog = within(
      await screen.findByRole("dialog", { name: "Claim account" }),
    );
    await user.type(dialog.getByLabelText("Username"), "Alice");
    await user.type(
      dialog.getByLabelText("Password"),
      "A private long password 1",
    );
    await user.type(
      dialog.getByLabelText("Confirm password"),
      "A private long password 1",
    );
    await user.click(dialog.getByRole("button", { name: "Claim account" }));
    await waitFor(() => expect(loadAccount()?.provider).toBe("password"));
    expect(guest.emittedEvents("account:claim")).toEqual([
      {
        username: "Alice",
        password: "A private long password 1",
        confirmation: "A private long password 1",
      },
    ]);
    await waitFor(() => expect(server.latest.role).toBe("member"));
    expect(server.latest.emittedEvents("room:join")).toContainEqual({
      slug: "general",
      includeActivity: true,
    });
    expect(JSON.stringify(loadAccount())).not.toContain(
      "A private long password 1",
    );
    expect(JSON.stringify(loadSession())).not.toContain(
      "A private long password 1",
    );
    expect(await screen.findByRole("dialog", { name: "Alice" })).toBeVisible();
  });
});

describe("somebody signed in", () => {
  beforeEach(() => {
    saveAccount(ACCOUNT);
  });

  it("has their profile in the header of the lobby", async () => {
    stubBackend({ providers: ["google"] });
    setup();

    expect(
      await screen.findByRole("button", { name: "Account menu: Alice" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Login" })).toBeNull();
  });

  it("focuses the first room when the rooms sidebar button is selected", async () => {
    stubBackend();
    const { user } = setup();
    const sidebar = await screen.findByRole("complementary", { name: "Chats" });
    await user.click(
      within(sidebar).getByRole("button", { name: "Rooms", current: "page" }),
    );
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: /^Join General/ }),
      ).toHaveFocus(),
    );
  });

  it.each(["pointer", "keyboard"])(
    "focuses site pages after %s footer navigation",
    async (input) => {
      onTestFinished(trackInputMode());
      stubBackend();
      const { user } = setup();
      await screen.findByRole("region", { name: "Explore rooms" });
      for (const label of [
        "Terms of use",
        "Privacy policy",
        "How it is built",
      ]) {
        const link = screen.getByRole("link", { name: label });
        if (input === "pointer") await user.click(link);
        else {
          link.focus();
          await user.keyboard("{Enter}");
        }
        await waitFor(() =>
          expect(
            within(
              screen.getByRole("navigation", { name: "You are here" }),
            ).getByRole("link", { name: "Winkly" }),
          ).toHaveFocus(),
        );
        if (input === "pointer")
          expect(document.documentElement).toHaveAttribute(
            "data-pointer",
            "mouse",
          );
        else
          expect(document.documentElement).not.toHaveAttribute("data-pointer");
      }
    },
  );

  it("joins a room without being asked for a nickname, as the account", async () => {
    stubBackend();
    const server = makeFakeServer();
    const { user } = setup(server);

    await user.click(
      await screen.findByRole("button", { name: /^Join General/ }),
    );

    expect(
      await screen.findByRole("log", { name: "General" }),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText(/Nickname/)).toBeNull();
    expect(server.createSocket.mock.calls[0]?.slice(0, 2)).toEqual([
      "Alice",
      "member-abc",
    ]);
    expect(server.latest?.role).toBe("member");
    expect(loadSession()).toMatchObject({
      nickname: "Alice",
      token: "member-abc",
    });
  });

  it("is brought back into the room a reload finds them in", async () => {
    stubBackend();
    saveSession({ nickname: "Alice", token: "member-abc" });
    window.history.replaceState(null, "", "/rooms/general");
    const server = makeFakeServer();

    setup(server);

    expect(
      await screen.findByRole("log", { name: "General" }),
    ).toBeInTheDocument();
    expect(server.createSocket.mock.calls[0]?.[1]).toBe("member-abc");
  });

  it.each([false, true])(
    "returns directly to the room after provider login (saved session: %s)",
    async (savedSession) => {
      stubBackend();
      if (savedSession) saveSession({ nickname: "Alice", token: "member-abc" });
      window.history.replaceState(null, "", "/rooms/general");
      const server = makeFakeServer();
      let completeJoin: (() => void) | undefined;
      const createSocket = server.createSocket.getMockImplementation()!;
      server.createSocket.mockImplementation((...args) => {
        const socket = createSocket(...args);
        const emit = socket.emit.bind(socket);
        vi.spyOn(socket, "emit").mockImplementation((event, payload, ack) => {
          if (event === "room:join") {
            completeJoin = () => emit(event, payload, ack);
          } else emit(event, payload, ack);
        });
        return socket;
      });
      let lobbyShown = false;
      const observer = new MutationObserver(() => {
        if (screen.queryByRole("region", { name: "Explore rooms" }))
          lobbyShown = true;
      });
      observer.observe(document.body, { childList: true, subtree: true });

      try {
        setup(server);

        expect(
          screen.getByRole("banner", { name: "Winkly" }),
        ).not.toHaveTextContent(/\S/);
        await waitFor(() => expect(completeJoin).toBeDefined());
        expect(
          screen.getByRole("banner", { name: "Winkly" }),
        ).not.toHaveTextContent(/\S/);
        await act(async () => completeJoin?.());
        expect(
          await screen.findByRole("log", { name: "General" }),
        ).toBeInTheDocument();
        expect(
          within(screen.getByRole("banner", { name: "Winkly" })).getByRole(
            "button",
            {
              name: "Account menu: Alice",
            },
          ),
        ).toBeVisible();
        expect(screen.queryByLabelText(/Nickname/)).toBeNull();
        expect(server.createSocket.mock.calls[0]?.[1]).toBe("member-abc");
        expect(lobbyShown).toBe(false);
      } finally {
        observer.disconnect();
      }
    },
  );

  it("sees the account in their profile, and not the offer to make one", async () => {
    stubBackend({ providers: ["google"] });
    const { user } = setup(makeFakeServer());
    await user.click(
      await screen.findByRole("button", { name: /^Join General/ }),
    );

    await user.click(
      await screen.findByRole("button", { name: "Account menu: Alice" }),
    );
    await user.click(
      await screen.findByRole("menuitem", { name: "Your profile" }),
    );

    const dialog = within(await screen.findByRole("dialog"));
    expect(
      await dialog.findByRole("heading", { name: "Alice" }),
    ).toBeInTheDocument();
    expect(dialog.queryByRole("button", { name: "Claim account" })).toBeNull();
    expect(dialog.queryByRole("button", { name: "Sign out" })).toBeNull();
    expect(dialog.queryByRole("link", { name: /Continue with/ })).toBeNull();
    // The profile can still be changed, like a guest's: the name the chat shows, and the picture.
    await user.click(dialog.getByRole("button", { name: "Edit profile" }));
    expect(dialog.getByLabelText(/Display name/)).toHaveValue("Alice");
    expect(dialog.getByRole("group", { name: "Avatar" })).toBeInTheDocument();
  });

  it("can change the picture they are shown by", async () => {
    vi.stubGlobal(
      "Image",
      class extends Image {
        constructor() {
          super();
          this.decode = () => Promise.resolve();
        }
      },
    );
    const context: Pick<CanvasRenderingContext2D, "drawImage"> = {
      drawImage: vi.fn(),
    };
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      ...context,
    } as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation(
      (callback) => {
        callback(new Blob(["avatar"], { type: "image/webp" }));
      },
    );
    stubBackend();
    const server = makeFakeServer();
    const { user } = setup(server);
    await user.click(
      await screen.findByRole("button", { name: /^Join General/ }),
    );
    await user.click(
      await screen.findByRole("button", { name: "Account menu: Alice" }),
    );
    await user.click(
      await screen.findByRole("menuitem", { name: "Your profile" }),
    );
    const dialog = within(await screen.findByRole("dialog"));
    await user.click(dialog.getByRole("button", { name: "Edit profile" }));
    await user.click(dialog.getByRole("radio", { name: "Avatar 3" }));
    await waitFor(() =>
      expect(dialog.getByRole("radio", { name: "Avatar 3" })).toBeChecked(),
    );
    await user.click(dialog.getByRole("button", { name: "Save profile" }));

    await waitFor(() =>
      expect(server.latest?.emittedEvents("profile:update")).toEqual([
        { picture: expect.any(String) },
      ]),
    );
    expect(loadAccount()?.picture).not.toBe(ACCOUNT.picture);
    expect(server.latest.emittedEvents("profile:update")[0]).toEqual({
      picture: loadAccount()?.picture,
    });
  });

  it("keeps the changes to their profile in the account of this browser too", async () => {
    stubBackend();
    const { user } = setup(makeFakeServer());
    await user.click(
      await screen.findByRole("button", { name: /^Join General/ }),
    );
    await user.click(
      await screen.findByRole("button", { name: "Account menu: Alice" }),
    );
    await user.click(
      await screen.findByRole("menuitem", { name: "Your profile" }),
    );
    const dialog = within(await screen.findByRole("dialog"));
    await user.click(dialog.getByRole("button", { name: "Edit profile" }));
    await user.clear(dialog.getByLabelText(/Display name/));
    await user.type(dialog.getByLabelText(/Display name/), "Alicia");
    await user.click(dialog.getByRole("button", { name: "Save profile" }));

    expect(
      await screen.findByRole("button", {
        name: "Account menu: Alicia",
        hidden: true,
      }),
    ).toBeInTheDocument();
    expect(loadAccount()?.nickname).toBe("Alicia");
  });

  describe("from the lobby", () => {
    async function openProfileInLobby(
      user: ReturnType<typeof userEvent.setup>,
    ) {
      await user.click(
        await screen.findByRole("button", { name: "Account menu: Alice" }),
      );
      await user.click(
        await screen.findByRole("menuitem", { name: "Your profile" }),
      );

      return within(await screen.findByRole("dialog", { name: "Alice" }));
    }

    it("shows the same profile as in a room", async () => {
      stubBackend();
      const { user } = setup();

      const dialog = await openProfileInLobby(user);

      expect(
        await dialog.findByRole("heading", { name: "Alice" }),
      ).toBeInTheDocument();
      expect(
        dialog.getByRole("button", { name: "Edit profile" }),
      ).toBeInTheDocument();
    });

    it("changes the account on the server with the token, and shows the change", async () => {
      const fetchMock = stubBackend();
      const { user } = setup();
      const dialog = await openProfileInLobby(user);
      await user.click(dialog.getByRole("button", { name: "Edit profile" }));
      await user.clear(dialog.getByLabelText(/Display name/));
      await user.type(dialog.getByLabelText(/Display name/), "Alicia");
      fireEvent.change(dialog.getByLabelText("Day"), {
        target: { value: "01" },
      });
      await user.click(dialog.getByLabelText("Month"));
      await user.click(await screen.findByRole("option", { name: "January" }));
      fireEvent.change(dialog.getByLabelText("Year"), {
        target: { value: BIRTH_DATE.slice(0, 4) },
      });
      await user.click(dialog.getByRole("button", { name: "Save profile" }));

      expect(await dialog.findByText("29")).toBeInTheDocument();
      const [, init] = callsTo(fetchMock, "/me").find(
        ([, request]) => request?.method === "PATCH",
      ) as [string, RequestInit];
      expect(init.headers).toMatchObject({
        Authorization: "Bearer member-abc",
      });
      expect(JSON.parse(String(init.body))).toEqual({
        nickname: "Alicia",
        birthDate: BIRTH_DATE,
      });
      expect(
        await screen.findByRole("button", {
          name: "Account menu: Alicia",
          hidden: true,
        }),
      ).toBeInTheDocument();
      expect(loadAccount()).toMatchObject({ nickname: "Alicia", age: 29 });
    });

    it("says why the server refused, and keeps the form", async () => {
      stubBackend({
        update: () => ({
          status: 409,
          body: { error: "reserved_nickname" },
        }),
      });
      const { user } = setup();
      const dialog = await openProfileInLobby(user);
      await user.click(dialog.getByRole("button", { name: "Edit profile" }));
      await user.clear(dialog.getByLabelText(/Display name/));
      await user.type(dialog.getByLabelText(/Display name/), "Taken");
      await user.click(dialog.getByRole("button", { name: "Save profile" }));

      expect(await dialog.findByRole("alert")).toHaveTextContent(
        "That nickname is reserved. Pick another one.",
      );
      expect(loadAccount()?.nickname).toBe("Alice");
    });
  });

  describe("signing out", () => {
    it("forgets the account and leaves the room, and the lobby offers to sign in again", async () => {
      stubBackend({ providers: ["google"] });
      const { user } = setup(makeFakeServer());
      await user.click(
        await screen.findByRole("button", { name: /^Join General/ }),
      );
      await user.click(
        await screen.findByRole("button", { name: "Account menu: Alice" }),
      );
      await user.click(
        await screen.findByRole("menuitem", { name: "Sign out" }),
      );

      expect(
        await screen.findByRole("region", { name: "Explore rooms" }),
      ).toBeInTheDocument();
      expect(loadAccount()).toBeNull();
      expect(loadSession()).toBeNull();
      await waitFor(() =>
        expect(
          screen.queryByRole("button", { name: /^Account menu:/ }),
        ).toBeNull(),
      );
    });

    it("is possible from the lobby too", async () => {
      stubBackend({ providers: ["google"] });
      const { user } = setup();
      await user.click(
        await screen.findByRole("button", { name: "Account menu: Alice" }),
      );
      await user.click(
        await screen.findByRole("menuitem", { name: "Sign out" }),
      );

      await waitFor(() =>
        expect(
          screen.queryByRole("button", { name: /^Account menu:/ }),
        ).toBeNull(),
      );
      expect(loadAccount()).toBeNull();
    });
  });

  describe("deleting the account", () => {
    async function askToDelete(user: ReturnType<typeof userEvent.setup>) {
      await user.click(
        await screen.findByRole("button", { name: "Account menu: Alice" }),
      );
      await user.click(
        await screen.findByRole("menuitem", { name: "Account settings" }),
      );
      const dialog = within(await screen.findByRole("dialog"));
      await user.click(
        dialog.getByRole("button", { name: "Delete my account" }),
      );
      return dialog;
    }

    it("asks first, and says what it means", async () => {
      stubBackend();
      const { user } = setup();

      const dialog = await askToDelete(user);

      expect(
        dialog.getByText(/This deletes your account and frees your nickname/),
      ).toBeInTheDocument();
      await user.click(dialog.getByRole("button", { name: "Cancel" }));
      expect(
        dialog.getByRole("button", { name: "Delete my account" }),
      ).toBeInTheDocument();
      expect(loadAccount()).not.toBeNull();
    });

    it("deletes it on the server with the token, and forgets it here", async () => {
      const fetchMock = stubBackend();
      const { user } = setup();
      const dialog = await askToDelete(user);

      await user.click(
        dialog.getByRole("button", { name: "Yes, delete my account" }),
      );

      await waitFor(() => expect(loadAccount()).toBeNull());
      const [, init] = callsTo(fetchMock, "/me").find(
        ([, request]) => request?.method === "DELETE",
      ) as [string, RequestInit];
      expect(init.headers).toEqual({ Authorization: "Bearer member-abc" });
    });

    it("keeps the account, and says why, when the server cannot delete it", async () => {
      stubBackend({
        remove: () => ({ status: 503, body: { error: "unavailable" } }),
      });
      const { user } = setup();
      const dialog = await askToDelete(user);

      await user.click(
        dialog.getByRole("button", { name: "Yes, delete my account" }),
      );

      expect(await dialog.findByRole("alert")).toHaveTextContent(
        "temporarily unavailable",
      );
      expect(loadAccount()).not.toBeNull();
    });
  });
});

describe("an account that does not work any more", () => {
  beforeEach(() => {
    saveAccount(ACCOUNT);
  });

  it("is forgotten when the page opens and the server does not know it", async () => {
    stubBackend({
      me: () => ({ status: 401, body: { error: "invalid_token" } }),
    });
    setup();

    await waitFor(() => expect(loadAccount()).toBeNull());
    expect(
      screen.queryByRole("button", { name: "Account menu: Alice" }),
    ).toBeNull();
  });

  it("is kept when the server cannot be reached, so a bad moment does not sign anybody out", async () => {
    stubBackend({
      me: () => ({ status: 503, body: { error: "unavailable" } }),
    });
    setup();

    expect(
      await screen.findByRole("button", { name: "Account menu: Alice" }),
    ).toBeInTheDocument();
    expect(loadAccount()).not.toBeNull();
  });

  it("is forgotten when a room refuses its token, and the guest is asked for a nickname instead", async () => {
    let asked = 0;
    stubBackend({
      me: () =>
        ++asked === 1
          ? { body: accountSession() }
          : { status: 401, body: { error: "invalid_token" } },
      renew: () => ({ status: 401, body: { error: "invalid_token" } }),
    });
    const server = makeFakeServer();
    server.failNextConnections("invalid_token");
    const { user } = setup(server);
    await user.click(
      await screen.findByRole("button", { name: /Join General/ }),
    );

    expect(await screen.findByLabelText(/Nickname/)).toBeInTheDocument();
    expect(loadAccount()).toBeNull();
  });

  it("renews an expired access token and retries joining without signing out", async () => {
    let asked = 0;
    const backend = stubBackend({
      me: () =>
        ++asked === 1
          ? { body: accountSession() }
          : { status: 401, body: { error: "invalid_token" } },
      renew: () => ({ body: accountSession("renewed-member") }),
    });
    const server = makeFakeServer();
    server.failNextConnections("invalid_token");
    const { user } = setup(server);
    await waitFor(() =>
      expect(callsTo(backend, "/api/session/start")).toHaveLength(1),
    );

    await user.click(
      await screen.findByRole("button", { name: /Join General/ }),
    );

    await waitFor(() => expect(loadAccount()?.token).toBe("renewed-member"));
    await waitFor(() => expect(loadSession()?.token).toBe("renewed-member"));
    expect(screen.queryByLabelText(/Nickname/)).toBeNull();
  });

  it("keeps the account when renewal fails after an expired token", async () => {
    let asked = 0;
    const backend = stubBackend({
      me: () =>
        ++asked === 1
          ? { body: accountSession() }
          : { status: 401, body: { error: "invalid_token" } },
      renew: () => ({ status: 503, body: { error: "unavailable" } }),
    });
    const server = makeFakeServer();
    server.failNextConnections("invalid_token");
    const { user } = setup(server);
    await waitFor(() =>
      expect(callsTo(backend, "/api/session/start")).toHaveLength(1),
    );

    await user.click(
      await screen.findByRole("button", { name: /Join General/ }),
    );

    await waitFor(() =>
      expect(callsTo(backend, "/api/session/renew")).toHaveLength(1),
    );
    expect(loadAccount()?.token).toBe("member-abc");
    expect(screen.queryByLabelText(/Nickname/)).toBeNull();
  });
});
