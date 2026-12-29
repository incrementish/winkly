import { expect, test } from "@playwright/test";

test("sidebar and room messages show yellow favorite stars and distinct block/report indicators", async ({
  page,
}) => {
  await page.goto("/");
  await page.evaluate(async () => {
    const paths = [
      "/node_modules/.vite/deps/react.js",
      "/node_modules/.vite/deps/react-dom_client.js",
      "/src/components/chat/DirectLists/DirectLists.tsx",
      "/src/components/chat/MessageRow/MessageRow.tsx",
    ];
    const [
      { default: React },
      { default: ReactDOM },
      { PersonListRow },
      { MessageGroup },
    ] = await Promise.all(paths.map((path) => import(path)));
    document.getElementById("root")!.style.display = "none";
    const fixture = document.createElement("main");
    fixture.id = "person-status-fixture";
    fixture.style.cssText = "padding:32px";
    document.body.append(fixture);
    const status = { favorite: true, blocked: true, reported: true };
    const person = {
      guestId: "bob",
      nickname: "Bob",
      role: "member",
      avatar: "other",
    };
    ReactDOM.createRoot(fixture).render(
      React.createElement(
        React.Fragment,
        null,
        React.createElement(PersonListRow, { person, ...status }),
        React.createElement(
          "ul",
          null,
          React.createElement(MessageGroup, {
            ...person,
            ...status,
            mine: false,
            messages: [
              {
                id: "status-message",
                text: "Hello",
                sentAt: new Date().toISOString(),
              },
            ],
          }),
        ),
      ),
    );
  });
  const fixture = page.locator("#person-status-fixture");
  await expect(fixture.locator("svg.lucide-star")).toHaveCount(2);
  const yellow = await page.evaluate(() => {
    const sample = document.createElement("span");
    sample.style.color = "var(--color-yellow-400)";
    document.body.append(sample);
    const color = getComputedStyle(sample).color;
    sample.remove();
    return color;
  });
  for (const width of [1280, 320]) {
    await page.setViewportSize({ width, height: 900 });
    for (const star of await fixture.locator("svg.lucide-star").all()) {
      await expect(star).toBeVisible();
      await expect(star).toHaveCSS("color", yellow);
      await expect(star).toHaveCSS("fill", yellow);
    }
    await expect(fixture.locator("svg.lucide-ban")).toHaveCount(2);
    await expect(fixture.locator("svg.lucide-flag")).toHaveCount(2);
    expect(
      await page.evaluate(() => document.body.scrollWidth),
    ).toBeLessThanOrEqual(width);
  }
});

for (const width of [1280, 375]) {
  test(`message action bars close immediately outside either edge at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await page.evaluate(async () => {
      const paths = [
        "/node_modules/.vite/deps/react.js",
        "/node_modules/.vite/deps/react-dom_client.js",
        "/src/components/chat/MessageEntry/MessageEntry.tsx",
      ];
      const [{ default: React }, { default: ReactDOM }, { MessageEntry }] =
        await Promise.all(paths.map((path) => import(path)));
      document.getElementById("root")!.style.display = "none";
      const fixture = document.createElement("main");
      fixture.style.cssText =
        "margin:100px 32px;width:min(600px,calc(100vw - 64px))";
      document.body.append(fixture);
      ReactDOM.createRoot(fixture).render(
        React.createElement(
          MessageEntry,
          {
            id: "hover-fixture",
            mine: false,
            sentAt: new Date().toISOString(),
            timeId: "hover-fixture-time",
            reacted: [],
            reactions: { ownIds: ["self"], onReact: () => {} },
            onReport: () => {},
            actions: React.createElement("button", { type: "button" }, "Block"),
          },
          React.createElement(
            "div",
            { style: { height: 80, background: "#262626" } },
            "Hover fixture message",
          ),
        ),
      );
    });
    const bubble = page.getByText("Hover fixture message", { exact: true });
    const bar = page.locator("[data-bar]:not([role])");
    const pill = bar.locator(":scope > div > div");
    for (const side of ["left", "right"] as const) {
      await bubble.hover();
      await expect(bar).toBeVisible();
      const bounds = (await pill.boundingBox())!;
      const messageBounds = (await bubble.boundingBox())!;
      expect(bounds.x - messageBounds.x).toBeGreaterThan(4);
      await page.mouse.move(
        bounds.x + bounds.width / 2,
        bounds.y + bounds.height + 2,
      );
      await expect(bar).toBeVisible();
      await pill.getByRole("button", { name: "Block", exact: true }).hover();
      await expect(bar).toBeVisible();
      await page.mouse.move(
        side === "left" ? bounds.x - 2 : bounds.x + bounds.width + 2,
        bounds.y + bounds.height / 2,
      );
      await expect(bar).toBeHidden();
    }
  });
}

for (const width of [1280, 375, 320]) {
  test(`page navigation starts at the top without moving the outgoing view at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/about");
    await page
      .getByRole("link", { name: "Privacy policy", exact: true })
      .waitFor();
    await page.evaluate(async () => {
      window.scrollTo({
        top: document.documentElement.scrollHeight,
        behavior: "instant",
      });
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      );
      const outgoing =
        document.querySelector("main div.contents")!.parentElement!;
      const trace = {
        before: outgoing.getBoundingClientRect().top,
        frames: [] as { outgoing: number; scroll: number }[],
        done: false,
      };
      Reflect.set(window, "pageTransitionScroll", trace);
      const capture = () => {
        const leaving = document.querySelector(
          'main div.contents[aria-hidden="true"]',
        )?.parentElement;
        if (leaving)
          trace.frames.push({
            outgoing: leaving.getBoundingClientRect().top,
            scroll: window.scrollY,
          });
        trace.done = !leaving && trace.frames.length > 0;
        if (!trace.done) requestAnimationFrame(capture);
      };
      requestAnimationFrame(capture);
    });
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(100);
    await page
      .getByRole("link", { name: "Privacy policy", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "Privacy policy", exact: true }),
    ).toBeVisible();
    await page.waitForFunction(
      () => Reflect.get(window, "pageTransitionScroll")?.done,
    );
    const trace = await page.evaluate(
      () =>
        Reflect.get(window, "pageTransitionScroll") as {
          before: number;
          frames: { outgoing: number; scroll: number }[];
        },
    );
    expect(trace.frames.length).toBeGreaterThan(0);
    for (const frame of trace.frames) {
      expect(frame.scroll).toBe(0);
      expect(Math.abs(frame.outgoing - trace.before)).toBeLessThan(1);
    }
    expect(await page.evaluate(() => window.scrollY)).toBe(0);

    await page.goBack();
    await expect(page).toHaveURL(/\/about$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "How Winkly is built",
    );
    await expect(
      page.locator('main div.contents[aria-hidden="true"]'),
    ).toHaveCount(0);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);

    await page.evaluate(() =>
      window.scrollTo({ top: 500, behavior: "instant" }),
    );
    await page.goForward();
    await expect(
      page.getByRole("heading", { name: "Privacy policy", exact: true }),
    ).toBeVisible();
    await expect(
      page.locator('main div.contents[aria-hidden="true"]'),
    ).toHaveCount(0);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  });
}
