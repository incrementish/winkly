import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import "../../../i18n";
import { AdminToolsPanel } from "./AdminToolsPanel";

afterEach(() => {
  vi.restoreAllMocks();
  document.documentElement.style.removeProperty("--composer-surface-top");
  document.documentElement.style.removeProperty("--header-height");
});

it("keeps the movable panel above a changing composer and restores viewport bounds outside a room", async () => {
  const root = document.documentElement;
  root.style.setProperty("--header-height", "56px");
  root.style.setProperty("--composer-surface-top", "700px");
  vi.spyOn(root, "clientWidth", "get").mockReturnValue(1000);
  vi.spyOn(root, "clientHeight", "get").mockReturnValue(800);
  const original = HTMLElement.prototype.getBoundingClientRect;
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
    function (this: HTMLElement) {
      if (
        this.getAttribute("aria-label") === "Admin tools" &&
        this.getAttribute("role") === "region"
      ) {
        return DOMRect.fromRect({
          x: Number.parseFloat(this.style.left) || 8,
          y: Number.parseFloat(this.style.top) || 64,
          width: 200,
          height: 200,
        });
      }
      return original.call(this);
    },
  );
  render(
    <AdminToolsPanel open onToggle={() => {}}>
      Tools
    </AdminToolsPanel>,
  );
  const panel = screen.getByRole("region", { name: "Admin tools" });
  const handle = screen.getByRole("button", { name: "Move Admin tools" });
  for (let i = 0; i < 20; i++)
    fireEvent.keyDown(handle, { key: "ArrowDown", shiftKey: true });
  expect(panel.style.top).toBe("492px");

  root.style.setProperty("--composer-surface-top", "550px");
  await waitFor(() => expect(panel.style.top).toBe("342px"));
  root.style.removeProperty("--composer-surface-top");
  await waitFor(() => {
    fireEvent.keyDown(handle, { key: "ArrowDown", shiftKey: true });
    expect(Number.parseFloat(panel.style.top)).toBeGreaterThan(342);
  });
});
