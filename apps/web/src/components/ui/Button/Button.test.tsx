import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { Button } from "./Button";
import { Field } from "../Field/Field";

describe("Button", () => {
  it("disables actions while loading without changing their label", async () => {
    const click = vi.fn();
    const { rerender } = render(
      <Button loading onClick={click}>
        Login
      </Button>,
    );
    const button = screen.getByRole("button", { name: "Login" });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");
    await userEvent.click(button);
    expect(click).not.toHaveBeenCalled();
    rerender(<Button onClick={click}>Login</Button>);
    await userEvent.click(screen.getByRole("button", { name: "Login" }));
    expect(click).toHaveBeenCalledOnce();
  });

  it("does not submit a form unless told to", async () => {
    const onSubmit = vi.fn((event: React.SubmitEvent) =>
      event.preventDefault(),
    );
    render(
      <form onSubmit={onSubmit}>
        <Button>Plain</Button>
        <Button type="submit" variant="primary">
          Send
        </Button>
      </form>,
    );

    await userEvent.click(screen.getByRole("button", { name: "Plain" }));
    expect(onSubmit).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });
});

describe("Field", () => {
  it("reveals and hides a password without changing it or submitting", async () => {
    const user = userEvent.setup();
    const submit = vi.fn((event: React.SubmitEvent) => event.preventDefault());
    render(
      <form onSubmit={submit}>
        <Field
          id="password"
          label="Password"
          type="password"
          autoComplete="new-password"
        />
      </form>,
    );
    const box = screen.getByLabelText("Password");
    await user.type(box, "sample-password");
    await user.click(screen.getByRole("button", { name: "Show password" }));
    expect(box).toHaveAttribute("type", "text");
    expect(box).toHaveAttribute("autocomplete", "new-password");
    expect(box).toHaveValue("sample-password");
    expect(box).toHaveFocus();
    expect(
      screen.getByRole("button", { name: "Hide password" }),
    ).toHaveAttribute("aria-pressed", "true");
    await user.keyboard("{Tab}{Enter}");
    expect(box).toHaveAttribute("type", "password");
    expect(box).toHaveValue("sample-password");
    expect(submit).not.toHaveBeenCalled();
  });

  it("disables password reveal with the field and omits it from other fields", () => {
    render(
      <>
        <Field id="password" label="Password" type="password" disabled />
        <Field id="email" label="Email" type="email" />
      </>,
    );
    expect(
      screen.getAllByRole("button", { name: "Show password" }),
    ).toHaveLength(1);
    expect(
      screen.getByRole("button", { name: "Show password" }),
    ).toBeDisabled();
  });

  it("labels the box and describes it by its hint", () => {
    render(<Field id="nick" label="Nickname" hint="2 to 24 letters" />);

    const box = screen.getByLabelText("Nickname");

    expect(box).toHaveAccessibleDescription("2 to 24 letters");
    expect(box).toHaveAttribute("aria-describedby", "nick-hint");
  });

  it("marks an invalid field and explains the error", () => {
    render(<Field id="nick" label="Nickname" hint="Needed" invalid />);

    expect(screen.getByLabelText("Nickname")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(screen.getByLabelText("Nickname")).toHaveAccessibleDescription(
      "Needed",
    );
  });

  it("has nothing to describe the box by without a hint", () => {
    render(<Field id="mail" label="Email" type="email" />);

    expect(screen.getByLabelText("Email")).not.toHaveAttribute(
      "aria-describedby",
    );
  });
});
