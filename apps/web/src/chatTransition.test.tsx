import { afterEach, expect, it, vi } from "vitest";
import { captureChatChrome } from "./chatTransition";

afterEach(() => {
  const style = document.documentElement.style;
  for (const name of Array.from(style))
    if (name.startsWith("--chat-")) style.removeProperty(name);
});

it("keeps the previous chrome heights while measuring the incoming chat, ignoring hidden footers", () => {
  const column = document.createElement("div");
  const header = document.createElement("div");
  header.className = "chat-header-surface";
  const hiddenFooter = document.createElement("div");
  hiddenFooter.className = "composer-surface";
  const footer = document.createElement("div");
  footer.className = "composer-surface";
  column.append(header, hiddenFooter, footer);
  const headerBounds = vi.spyOn(header, "getBoundingClientRect");
  const footerBounds = vi.spyOn(footer, "getBoundingClientRect");
  headerBounds.mockReturnValue(DOMRect.fromRect({ height: 64 }));
  footerBounds.mockReturnValue(
    DOMRect.fromRect({ x: 320, y: 800, height: 96 }),
  );
  captureChatChrome(column, "old");
  headerBounds.mockReturnValue(DOMRect.fromRect({ height: 96 }));
  footerBounds.mockReturnValue(
    DOMRect.fromRect({ x: 320, y: 832, height: 64 }),
  );
  captureChatChrome(column, "new");

  const style = document.documentElement.style;
  expect(style.getPropertyValue("--chat-old-header-height")).toBe("64px");
  expect(style.getPropertyValue("--chat-new-header-height")).toBe("96px");
  expect(style.getPropertyValue("--chat-old-footer-height")).toBe("96px");
  expect(style.getPropertyValue("--chat-new-footer-height")).toBe("64px");
  expect(style.getPropertyValue("--chat-old-footer-top")).toBe("800px");
  expect(style.getPropertyValue("--chat-new-footer-top")).toBe("832px");
  expect(style.getPropertyValue("--chat-new-footer-left")).toBe("320px");
});

it("collapses missing chrome to zero", () => {
  captureChatChrome(document.createElement("div"), "new");
  const style = document.documentElement.style;
  expect(style.getPropertyValue("--chat-new-header-height")).toBe("0px");
  expect(style.getPropertyValue("--chat-new-footer-height")).toBe("0px");
});
