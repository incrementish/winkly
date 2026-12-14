import {
  fireEvent,
  render,
  screen,
  waitFor,
  waitForElementToBeRemoved,
} from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { Modal } from "./Modal";

describe("modal closing", () => {
  it.each(["close button", "Escape", "outside click"])(
    "releases the page immediately after %s while leaving the exit mounted",
    async (method) => {
      const onClose = vi.fn();
      const onBackgroundClick = vi.fn();
      render(
        <>
          <button onClick={onBackgroundClick}>Background action</button>
          <Modal title="Example" closable onClose={onClose}>
            Modal content
          </Modal>
        </>,
      );
      const dialog = await screen.findByRole("dialog", { name: "Example" });
      const close = screen.getByRole("button", { name: "Close" });
      await waitFor(() => expect(close).toHaveFocus());
      const background = screen.getByText("Background action");

      if (method === "close button") fireEvent.click(close);
      else if (method === "Escape")
        fireEvent.keyDown(document, { key: "Escape" });
      else {
        fireEvent.pointerDown(dialog);
        fireEvent.pointerUp(dialog);
      }

      expect(dialog).toBeInTheDocument();
      expect(dialog).toHaveAttribute("inert");
      expect(dialog).toHaveStyle({ pointerEvents: "none" });
      expect(background.closest("[inert]")).toBeNull();
      expect(onClose).not.toHaveBeenCalled();
      fireEvent.click(background);
      expect(onBackgroundClick).toHaveBeenCalledOnce();
      await waitForElementToBeRemoved(dialog);
      expect(onClose).toHaveBeenCalledOnce();
    },
  );

  it("releases pointer events immediately when its controlled open state closes", async () => {
    const onClose = vi.fn();
    const { rerender } = render(
      <Modal title="Example" onClose={onClose}>
        Modal content
      </Modal>,
    );
    const dialog = await screen.findByRole("dialog", { name: "Example" });
    rerender(
      <Modal title="Example" open={false} onClose={onClose}>
        Modal content
      </Modal>,
    );
    expect(dialog).toBeInTheDocument();
    expect(dialog).toHaveAttribute("inert");
    expect(dialog).toHaveStyle({ pointerEvents: "none" });
    await waitForElementToBeRemoved(dialog);
    expect(onClose).not.toHaveBeenCalled();
  });
});
