import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ProfileDialog } from "./components/people/ProfileDialog/ProfileDialog";
import type { ActionResult } from "./chat/types";
import type { Area } from "react-easy-crop";

const photo = new Blob(["cropped photo"], { type: "image/webp" });
const area = vi.hoisted(() => ({ x: 0, y: 0, width: 300, height: 300 }));
vi.mock("./profilePhotoCrop", () => ({ cropProfilePhoto: async () => photo }));
vi.mock("react-easy-crop", async () => {
  const { useEffect } = await import("react");
  return {
    default: function Cropper({
      onCropComplete,
    }: {
      onCropComplete: (percentage: Area, pixels: Area) => void;
    }) {
      useEffect(() => onCropComplete(area, area), [onCropComplete]);
      return null;
    },
  };
});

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
  initialPicture = "lorelei:abc12345",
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
        picture: initialPicture,
      }}
    />,
  );
  await userEvent.click(screen.getByRole("button", { name: "Edit profile" }));
}
const uploads = () =>
  request.mock.calls.filter(([url]) => String(url).endsWith("/me/photo"));

async function stagePhoto() {
  await userEvent.upload(
    screen.getByLabelText("Upload profile photo", { selector: "input" }),
    new File(["source image"], "photo.png", { type: "image/png" }),
  );
  await userEvent.click(
    await screen.findByRole("button", { name: "Apply crop" }),
  );
  await screen.findByAltText("New profile photo preview");
}

describe("member photo saving", () => {
  it("uses responsive photo variants for the saved preview, not a local crop", async () => {
    await edit(async () => ({ ok: true }), true, picture);
    const preview = screen.getByAltText("New profile photo preview");
    expect(preview.getAttribute("srcset")).toContain("?size=96 96w");
    expect(preview.getAttribute("sizes")).toContain("83px");
    await stagePhoto();
    expect(
      screen.getByAltText("New profile photo preview"),
    ).not.toHaveAttribute("srcset");
  });

  it("puts a same-sized upload control first, without format instructions", async () => {
    await edit(async () => ({ ok: true }));
    const group = screen.getByRole("group", { name: "Avatar" });
    const upload = within(group).getByRole("button", {
      name: "Upload profile photo",
    });
    expect(group.querySelector(".grid")?.firstElementChild).toContainElement(
      upload,
    );
    expect(upload).toHaveClass("aspect-square", "w-full");
    expect(within(group).getAllByRole("radio")).toHaveLength(7);
    expect(screen.queryByText(/JPEG, PNG or WebP/)).toBeNull();
  });

  it("stages locally and uploads only on Save, then retries profile saving without another upload", async () => {
    const save = vi
      .fn<(changes: object) => Promise<ActionResult>>()
      .mockResolvedValueOnce({ ok: false, error: "unavailable" })
      .mockResolvedValueOnce({ ok: true });
    await edit(save);
    await stagePhoto();
    const group = screen.getByRole("group", { name: "Avatar" });
    const selected = within(group).getByRole("radio", { name: "Avatar 1" });
    expect(selected).toBeChecked();
    expect(
      within(group)
        .getAllByRole("radio")
        .filter((radio) => radio !== selected),
    ).not.toEqual(
      expect.arrayContaining([expect.objectContaining({ checked: true })]),
    );
    expect(group.querySelector(".grid")?.firstElementChild).toContainElement(
      screen.getByAltText("New profile photo preview"),
    );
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
    await stagePhoto();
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
    await stagePhoto();
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(uploads()).toHaveLength(0);
    expect(save).not.toHaveBeenCalled();
  });

  it("does not offer uploads to guests", async () => {
    await edit(async () => ({ ok: true }), false);
    expect(
      screen.queryByRole("button", { name: "Upload profile photo" }),
    ).toBeNull();
  });

  it("keeps a crop available for reselection and only uploads if that tile is selected", async () => {
    const save = vi.fn(async () => ({ ok: true as const }));
    await edit(save);
    await stagePhoto();
    const generated = screen.getByRole("radio", { name: "Avatar 3" });
    await userEvent.click(generated);
    expect(screen.getByRole("radio", { name: "Avatar 1" })).not.toBeChecked();
    await userEvent.click(screen.getByRole("radio", { name: "Avatar 1" }));
    expect(generated).not.toBeChecked();
    await userEvent.click(generated);
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(uploads()).toHaveLength(0);
    expect(save).toHaveBeenCalledWith({
      picture: generated.getAttribute("value"),
    });
  });

  it("retains an existing uploaded photo in the first slot when choosing other avatars", async () => {
    await edit(async () => ({ ok: true }), true, picture);
    const uploaded = screen.getByRole("radio", { name: "Avatar 1" });
    expect(uploaded).toBeChecked();
    await userEvent.click(screen.getByRole("radio", { name: "Avatar 2" }));
    expect(uploaded).not.toBeChecked();
    await userEvent.click(uploaded);
    expect(uploaded).toBeChecked();
  });

  it("shows the standard size error above 10 MB and accepts the exact limit", async () => {
    await edit(async () => ({ ok: true }));
    const input = screen.getByLabelText("Upload profile photo", {
      selector: "input",
    });
    await userEvent.upload(
      input,
      new File([new Uint8Array(10_000_001)], "large.png", {
        type: "image/png",
      }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "no larger than 10 MB",
    );
    expect(
      screen.queryByRole("dialog", { name: "Crop profile photo" }),
    ).toBeNull();
    expect(screen.getByRole("radio", { name: "Avatar 2" })).toBeChecked();
    await userEvent.upload(
      input,
      new File([new Uint8Array(10_000_000)], "allowed.png", {
        type: "image/png",
      }),
    );
    expect(
      await screen.findByRole("dialog", { name: "Crop profile photo" }),
    ).toBeVisible();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(uploads()).toHaveLength(0);
  });
});
