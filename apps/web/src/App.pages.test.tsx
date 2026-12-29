import { act, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ROOMS, setup } from "./test/app";

// The rooms, one sign-in provider, and no terms (they are not what these tests are about).
beforeEach(() => {
  vi.stubGlobal("fetch", async (url: string) => {
    const path = new URL(url).pathname;

    if (path === "/rooms") return Response.json(ROOMS);
    if (path === "/auth/providers") {
      return Response.json({ providers: ["google"] });
    }

    return Response.json({}, { status: 404 });
  });
});

const header = () => within(screen.getByRole("banner"));

describe("the pages of the site", () => {
  it("shows six same-sized room icons around the site mark", async () => {
    setup();
    await screen.findByRole("region", { name: "Explore rooms" });
    expect(screen.getAllByRole("banner")).toHaveLength(1);

    const hero = document.querySelector(".rooms-hero");
    if (!hero) throw new Error("The lobby hero should be visible");

    const decorations = [...hero.querySelectorAll(".rooms-decor-icon")];
    expect(decorations).toHaveLength(6);
    expect(hero.querySelector(".lobby-decor-orbit")).toBeNull();

    const sizes = decorations.map((decoration) =>
      decoration.querySelector("svg")?.getAttribute("width"),
    );
    expect(new Set(sizes).size).toBe(1);

    const icons = decorations
      .map(
        (decoration) =>
          decoration.querySelector("svg")?.getAttribute("class") ?? "",
      )
      .join(" ");
    expect(icons).toContain("lucide-heart");
    expect(icons).toContain("lucide-users-round");
    expect(icons).toContain("lucide-flame");
    expect(icons).toContain("lucide-mars");
    expect(icons).toContain("lucide-venus");
    expect(icons).toContain("lucide-non-binary");
    expect(hero.querySelector(".rooms-hero-art > div svg")).toHaveClass(
      "lucide-messages-square",
    );
  });

  it("keeps development progress out of the public navigation", async () => {
    setup();
    expect(
      await screen.findByRole("link", { name: "How it is built" }),
    ).toBeVisible();
    expect(screen.queryByRole("link", { name: "Roadmap" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Versions" })).toBeNull();
  });

  it("open from the lobby and the back button returns to it", async () => {
    const { user } = setup();

    await user.click(await screen.findByRole("link", { name: "Terms of use" }));

    expect(
      await screen.findByRole("heading", { level: 1, name: "Terms of use" }),
    ).toBeInTheDocument();
    expect(window.location.pathname).toBe("/terms");

    act(() => window.history.back());

    expect(
      await screen.findByRole("region", { name: "Explore rooms" }),
    ).toBeInTheDocument();
    expect(window.location.pathname).toBe("/");
  });

  it("go from one to another, and the title of the site leads back to the lobby", async () => {
    const { user } = setup();

    await user.click(await screen.findByRole("link", { name: "Terms of use" }));
    await user.click(
      await screen.findByRole("link", { name: "Privacy policy" }),
    );
    expect(
      await screen.findByRole("heading", { level: 1, name: "Privacy policy" }),
    ).toBeInTheDocument();

    await user.click(header().getByRole("link", { name: "Winkly" }));

    expect(
      await screen.findByRole("region", { name: "Explore rooms" }),
    ).toBeInTheDocument();
    expect(window.location.pathname).toBe("/");
  });

  it("have the header of the lobby, with direct settings and no login", async () => {
    const { user } = setup();
    await user.click(
      await screen.findByRole("link", { name: "How it is built" }),
    );

    await screen.findByRole("heading", { level: 1 });

    await user.click(header().getByRole("button", { name: "Settings" }));
    expect(
      await screen.findByRole("dialog", { name: "Settings" }),
    ).toBeVisible();
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(header().queryByRole("button", { name: "Login" })).toBeNull();
  });
});
