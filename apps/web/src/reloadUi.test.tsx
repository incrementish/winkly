import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { PopoverButton, PopoverPanel } from "@headlessui/react";
import { StrictMode } from "react";
import {
  BrowserRouter,
  MemoryRouter,
  useLocation,
  useNavigate,
} from "react-router";
import { describe, expect, it, vi } from "vitest";

import { ReloadUiContext, useReloadUi } from "./reloadUi";
import { ReloadPopover } from "./components/ReloadMenu";

function PickerPage() {
  const ui = useReloadUi();
  const location = useLocation();
  return (
    <ReloadUiContext value={{ ...ui, ready: true }}>
      <output aria-label="Address">{location.search}</output>
      <ReloadPopover name="attachments">
        <PopoverButton>Attachments</PopoverButton>
        <PopoverPanel>
          <output aria-label="Picker tab">{ui.picker ?? "none"}</output>
        </PopoverPanel>
      </ReloadPopover>
    </ReloadUiContext>
  );
}

function Page() {
  const ui = useReloadUi();
  const location = useLocation();
  const navigate = useNavigate();
  return (
    <>
      <output aria-label="Address">
        {location.pathname}
        {location.search}
      </output>
      <output aria-label="Dialog">{ui.dialog ?? "closed"}</output>
      <output aria-label="Admin tools">
        {ui.adminTools ? "open" : "closed"}
      </output>
      <output aria-label="Sidebar">
        {ui.sidebarClosed ? "closed" : "open"}
      </output>
      <output aria-label="Inbox">{ui.inboxOpen ? "open" : "closed"}</output>
      <button onClick={() => ui.setSidebarClosed(!ui.sidebarClosed)}>
        Toggle sidebar
      </button>
      <button onClick={() => ui.setInboxOpen(!ui.inboxOpen)}>
        Toggle inbox
      </button>
      <button onClick={() => ui.setAdminTools(!ui.adminTools)}>
        Toggle tools
      </button>
      <button onClick={() => ui.setPrivateChat("member:m-test")}>
        Open chat
      </button>
      <button onClick={() => ui.setDialog("profile")}>Profile</button>
      <button onClick={() => ui.setDialog(null)}>Finish closing dialog</button>
      <button onClick={() => navigate("/about")}>About</button>
      <button onClick={() => navigate(-1)}>Back</button>
      <button onClick={() => navigate(1)}>Forward</button>
      <button
        onClick={() => {
          ui.setMenu("rooms");
          ui.closeMenu("main");
        }}
      >
        Switch menus
      </button>
    </>
  );
}

describe("reload UI state", () => {
  it.each(["tools=admin", "tools=admin&sidebar=closed&inbox=open"])(
    "updates the address only once when opening a chat with %s",
    async (flags) => {
      window.history.replaceState(null, "", `/rooms/general?${flags}`);
      render(
        <BrowserRouter>
          <Page />
        </BrowserRouter>,
      );
      const push = vi.spyOn(window.history, "pushState");
      const replace = vi.spyOn(window.history, "replaceState");
      fireEvent.click(screen.getByText("Open chat"));
      await waitFor(() =>
        expect(screen.getByLabelText("Address")).toHaveTextContent(
          `/rooms/general?${flags}&chat=member%3Am-test`,
        ),
      );
      expect(push).toHaveBeenCalledTimes(1);
      expect(replace).not.toHaveBeenCalled();
      push.mockRestore();
      replace.mockRestore();
    },
  );

  it("keeps sidebar and inbox flags independent of menus and navigation", async () => {
    render(
      <MemoryRouter initialEntries={["/?keep=yes&sidebar=closed&inbox=open"]}>
        <Page />
      </MemoryRouter>,
    );
    expect(screen.getByLabelText("Sidebar")).toHaveTextContent("closed");
    expect(screen.getByLabelText("Inbox")).toHaveTextContent("open");
    fireEvent.click(screen.getByText("Switch menus"));
    fireEvent.click(screen.getByText("About"));
    await waitFor(() => {
      expect(screen.getByLabelText("Address")).toHaveTextContent(
        "/about?sidebar=closed&inbox=open",
      );
    });
    fireEvent.click(screen.getByText("Toggle sidebar"));
    fireEvent.click(screen.getByText("Toggle inbox"));
    await waitFor(() =>
      expect(screen.getByLabelText("Address")).toHaveTextContent(/^\/about$/),
    );
  });

  it.each(["tools=admin", "menu=admin"])(
    "restores persistent admin tools from %s independently of menus, dialogs and navigation",
    async (flag) => {
      render(
        <MemoryRouter initialEntries={[`/?${flag}`]}>
          <Page />
        </MemoryRouter>,
      );
      expect(screen.getByLabelText("Admin tools")).toHaveTextContent("open");
      await waitFor(() =>
        expect(screen.getByLabelText("Address")).toHaveTextContent(
          "/?tools=admin",
        ),
      );
      fireEvent.click(screen.getByText("Switch menus"));
      await waitFor(() =>
        expect(screen.getByLabelText("Address")).toHaveTextContent(
          "menu=rooms",
        ),
      );
      expect(screen.getByLabelText("Admin tools")).toHaveTextContent("open");
      fireEvent.click(screen.getByText("Profile"));
      await waitFor(() =>
        expect(screen.getByLabelText("Address")).toHaveTextContent(
          "dialog=profile",
        ),
      );
      expect(screen.getByLabelText("Admin tools")).toHaveTextContent("open");
      fireEvent.click(screen.getByText("About"));
      await waitFor(() =>
        expect(screen.getByLabelText("Address")).toHaveTextContent(
          "/about?tools=admin",
        ),
      );
      expect(screen.getByLabelText("Dialog")).toHaveTextContent("closed");
      fireEvent.click(screen.getByText("Toggle tools"));
      await waitFor(() =>
        expect(screen.getByLabelText("Address")).toHaveTextContent(/^\/about$/),
      );
      expect(screen.getByLabelText("Admin tools")).toHaveTextContent("closed");
    },
  );

  it("does not let a closing menu clear a newly opened menu", async () => {
    render(
      <MemoryRouter initialEntries={["/?menu=main"]}>
        <Page />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByText("Switch menus"));
    await waitFor(() =>
      expect(screen.getByLabelText("Address")).toHaveTextContent(
        "/?menu=rooms",
      ),
    );
  });

  it("opens a menu over a closing dialog without the late dismissal clearing the menu", async () => {
    render(
      <MemoryRouter initialEntries={["/?dialog=profile"]}>
        <Page />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByText("Switch menus"));
    expect(screen.getByLabelText("Dialog")).toHaveTextContent("closed");
    fireEvent.click(screen.getByText("Finish closing dialog"));
    await waitFor(() =>
      expect(screen.getByLabelText("Address")).toHaveTextContent(
        "/?menu=rooms",
      ),
    );
  });

  it("preserves the restored picker tab through Strict Mode effect replay", async () => {
    render(
      <StrictMode>
        <MemoryRouter
          initialEntries={["/rooms/general?menu=attachments&picker=youtube"]}
        >
          <PickerPage />
        </MemoryRouter>
      </StrictMode>,
    );
    await waitFor(() =>
      expect(screen.getByLabelText("Picker tab")).toHaveTextContent("youtube"),
    );
    expect(screen.getByLabelText("Address")).toHaveTextContent(
      "?menu=attachments&picker=youtube",
    );
    fireEvent.click(screen.getByText("Attachments"));
    await waitFor(() =>
      expect(screen.getByLabelText("Address")).toBeEmptyDOMElement(),
    );
  });

  it.each(["profile", "settings"])(
    "restores %s on first load and cleans invalid values",
    async (dialog) => {
      render(
        <MemoryRouter
          initialEntries={[`/?dialog=${dialog}&menu=unknown&keep=yes`]}
        >
          <Page />
        </MemoryRouter>,
      );
      expect(screen.getByLabelText("Dialog")).toHaveTextContent(dialog);
      await waitFor(() =>
        expect(screen.getByLabelText("Address")).toHaveTextContent(
          `/?keep=yes&dialog=${dialog}`,
        ),
      );
    },
  );

  it("replaces UI changes and does not replay them on Back or Forward", async () => {
    render(
      <MemoryRouter initialEntries={["/", "/rooms/general?dialog=sound"]}>
        <Page />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByText("Profile"));
    await waitFor(() =>
      expect(screen.getByLabelText("Address")).toHaveTextContent(
        "/rooms/general?dialog=profile",
      ),
    );
    fireEvent.click(screen.getByText("About"));
    await waitFor(() =>
      expect(screen.getByLabelText("Dialog")).toHaveTextContent("closed"),
    );
    fireEvent.click(screen.getByText("Back"));
    await waitFor(() =>
      expect(screen.getByLabelText("Address")).toHaveTextContent(
        /^\/rooms\/general$/,
      ),
    );
    expect(screen.getByLabelText("Dialog")).toHaveTextContent("closed");
    fireEvent.click(screen.getByText("Back"));
    await waitFor(() =>
      expect(screen.getByLabelText("Address")).toHaveTextContent(/^\/$/),
    );
    fireEvent.click(screen.getByText("Forward"));
    await waitFor(() =>
      expect(screen.getByLabelText("Address")).toHaveTextContent(
        /^\/rooms\/general$/,
      ),
    );
    expect(screen.getByLabelText("Dialog")).toHaveTextContent("closed");
  });
});
