import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ProfileDialog } from "./components/ProfileDialog";
import type { ActionResult } from "./chat/types";

const photo = new Blob(["cropped photo"], { type: "image/webp" });
vi.mock("./components/ProfilePhotoCrop", () => ({
  ProfilePhotoCrop: ({ onApply }: { onApply: (photo: Blob) => void }) => (
    <button type="button" onClick={() => onApply(photo)}>
      Stage cropped photo
    </button>
  ),
}));

const picture = `photo:${"a".repeat(32)}.webp`;
const account = {
  token: "member-token",
  provider: "password",
  nickname: "Alice",
  expiresAt: Date.now() + 60_000,
};
const request = vi.fn<typeof fetch>();
beforeEach(() => {
  vi.stubGlobal("fetch", request);
  vi.stubGlobal(
    "URL",
    class extends URL {
      static createObjectURL = vi.fn(() => "blob:preview");
      static revokeObjectURL = vi.fn();
    },
  );
  request.mockReset();
  request.mockImplementation(async (url) =>
    String(url).endsWith("/me/photo")
      ? Response.json({ picture })
      : Response.json({ providers: [], canDisconnect: false }),
  );
});

async function edit(
  save: (changes: object) => Promise<ActionResult>,
  member = true,
) {
  render(
    <ProfileDialog
      open
      onClose={() => {}}
      onSave={save}
      account={member ? account : null}
      onDelete={async () => {}}
      profile={{
        nickname: "Alice",
        role: member ? "member" : "guest",
        avatar: "other",
        picture: "lorelei:abc12345",
      }}
    />,
  );
  await userEvent.click(screen.getByRole("button", { name: "Edit profile" }));
}
const uploads = () =>
  request.mock.calls.filter(([url]) => String(url).endsWith("/me/photo"));

describe("member photo saving", () => {
  it("stages locally and uploads only on Save, then retries profile saving without another upload", async () => {
    const save = vi
      .fn<(changes: object) => Promise<ActionResult>>()
      .mockResolvedValueOnce({ ok: false, error: "unavailable" })
      .mockResolvedValueOnce({ ok: true });
    await edit(save);
    fireEvent.click(
      screen.getByRole("button", { name: "Stage cropped photo" }),
    );
    await screen.findByAltText("New profile photo preview");
    expect(uploads()).toHaveLength(0);
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByRole("alert");
    expect(uploads()).toEqual([
      [
        "http://localhost:4000/me/photo",
        expect.objectContaining({
          method: "POST",
          body: photo,
          headers: {
            Authorization: "Bearer member-token",
            "Content-Type": "image/webp",
          },
        }),
      ],
    ]);
    expect(save).toHaveBeenCalledWith({ picture });
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(2));
    expect(uploads()).toHaveLength(1);
  });

  it("keeps the current profile when the storage budget refuses an upload", async () => {
    request.mockImplementation(async (url) =>
      String(url).endsWith("/me/photo")
        ? Response.json({ error: "photo_storage_full" }, { status: 409 })
        : Response.json({ providers: [] }),
    );
    const save = vi.fn(async () => ({ ok: true as const }));
    await edit(save);
    fireEvent.click(
      screen.getByRole("button", { name: "Stage cropped photo" }),
    );
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Profile-photo storage is full",
    );
    expect(save).not.toHaveBeenCalled();
    expect(screen.getByRole("radio", { name: "Avatar 1" })).toBeChecked();
  });

  it("does not upload a cancelled crop", async () => {
    const save = vi.fn(async () => ({ ok: true as const }));
    await edit(save);
    fireEvent.click(
      screen.getByRole("button", { name: "Stage cropped photo" }),
    );
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(uploads()).toHaveLength(0);
    expect(save).not.toHaveBeenCalled();
  });

  it("does not offer uploads to guests", async () => {
    await edit(async () => ({ ok: true }), false);
    expect(
      screen.queryByRole("button", { name: "Stage cropped photo" }),
    ).toBeNull();
  });
});
