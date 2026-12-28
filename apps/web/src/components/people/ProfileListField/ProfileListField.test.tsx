import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "../../../i18n";
import { ProfileListField } from "./ProfileListField";

function setup(field: "interests" | "languages", initial: string[] = []) {
  const submit = vi.fn();
  function Form() {
    const [value, setValue] = useState(initial);
    return (
      <form
        onSubmit={(event) => {
          event.preventDefault();
          submit(value);
        }}
      >
        <ProfileListField
          field={field}
          value={value}
          onChange={setValue}
          disabled={false}
        />
        <button type="submit">Save choices</button>
      </form>
    );
  }
  render(<Form />);
  return { user: userEvent.setup(), submit };
}

beforeEach(async () => {
  await i18n.changeLanguage("en");
});
afterEach(async () => {
  await i18n.changeLanguage("en");
});

describe("profile multi-selects", () => {
  it("searches language names, native names and codes, selecting with keyboard without submitting the form", async () => {
    const { user, submit } = setup("languages", [
      "English",
      "A legacy language",
    ]);
    const input = screen.getByRole("combobox", { name: "Languages" });
    await user.click(input);
    await user.type(input, "dansk");
    expect(await screen.findByRole("option", { name: "Danish" })).toBeVisible();
    await user.keyboard("{ArrowDown}{Enter}");
    expect(screen.getByRole("button", { name: "Remove Danish" })).toBeVisible();
    expect(input).toHaveValue("");
    expect(submit).not.toHaveBeenCalled();
    await user.type(input, "zzzzzz");
    expect(await screen.findByText("No matching options.")).toBeVisible();
    expect(screen.queryByRole("option")).toBeNull();
    await user.clear(input);
    await user.type(input, "fr");
    await user.click(await screen.findByRole("option", { name: "French" }));
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: "Remove English" }));
    await user.click(screen.getByRole("button", { name: "Save choices" }));
    expect(submit).toHaveBeenLastCalledWith([
      "A legacy language",
      "Danish",
      "French",
    ]);
  });

  it("offers suggested and custom interests as individual items without commas or case-insensitive duplicates", async () => {
    const { user, submit } = setup("interests", ["gaming"]);
    const input = screen.getByRole("combobox", { name: "Interests" });
    await user.click(input);
    await user.type(input, "GAMING");
    expect(await screen.findByText("No matching options.")).toBeVisible();
    expect(screen.queryByRole("option")).toBeNull();
    await user.clear(input);
    await user.type(input, "hiki");
    await user.click(await screen.findByRole("option", { name: "Hiking" }));
    await user.type(input, "Arts, crafts");
    await user.click(
      await screen.findByRole("option", { name: "Add “Arts, crafts”" }),
    );
    const selected = screen.getByRole("list", { name: "Selected Interests" });
    expect(within(selected).getAllByRole("listitem")).toHaveLength(3);
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: "Remove Gaming" }));
    await user.click(screen.getByRole("button", { name: "Save choices" }));
    expect(submit).toHaveBeenLastCalledWith(["Hiking", "Arts, crafts"]);
  });

  it("enforces ten items, allows removal at the limit and bounds custom item length", async () => {
    const initial = Array.from(
      { length: 10 },
      (_, index) => `Interest ${index}`,
    );
    const { user, submit } = setup("interests", initial);
    const input = screen.getByRole("combobox", { name: "Interests" });
    expect(input).toBeDisabled();
    expect(
      screen.getByText("10 selected. Remove an item to choose another."),
    ).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Remove Interest 0" }));
    expect(input).toBeEnabled();
    await user.type(input, "x".repeat(45));
    expect(input).toHaveValue("x".repeat(40));
    await user.click(
      await screen.findByRole("option", { name: `Add “${"x".repeat(40)}”` }),
    );
    expect(input).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Save choices" }));
    expect(submit).toHaveBeenLastCalledWith([
      ...initial.slice(1),
      "x".repeat(40),
    ]);
  });

  it("shows localized language labels while saving stable values and preserving older selections", async () => {
    await i18n.changeLanguage("da");
    const { user, submit } = setup("languages", ["English"]);
    expect(screen.getByRole("button", { name: "Fjern engelsk" })).toBeVisible();
    const input = screen.getByRole("combobox", { name: "Sprog" });
    await user.type(input, "tysk");
    await user.click(await screen.findByRole("option", { name: "tysk" }));
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: "Save choices" }));
    expect(submit).toHaveBeenLastCalledWith(["English", "German"]);
  });
});
