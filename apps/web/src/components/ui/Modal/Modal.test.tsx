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

  it("can reopen before its previous dismissal finishes", async () => {
    const onClose = vi.fn();
    const content = (open: boolean) => (
      <Modal title="Example" open={open} closable onClose={onClose}>
        Modal content
      </Modal>
    );
    const { rerender } = render(content(true));
    const dialog = await screen.findByRole("dialog", { name: "Example" });
    await waitFor(() => expect(dialog).toHaveFocus());
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(dialog).toHaveAttribute("inert");
    rerender(content(false));
    rerender(content(true));
    await waitFor(() => expect(dialog).not.toHaveAttribute("inert"));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await waitForElementToBeRemoved(dialog);
    expect(onClose).toHaveBeenCalledOnce();
  });
});
