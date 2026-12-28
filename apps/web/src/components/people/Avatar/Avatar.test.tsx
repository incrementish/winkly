import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AvatarIcon } from "./Avatar";

describe("avatar photo sizing", () => {
  it.each([
    [{ small: true }, "24px"],
    [{}, "36px"],
    [{ large: true }, "56px"],
  ])("provides responsive photo variants for %s", (props, sizes) => {
    const { container } = render(
      <AvatarIcon
        avatar="other"
        picture={`photo:${"a".repeat(32)}.webp`}
        {...props}
      />,
    );
    const image = container.querySelector("img");
    expect(image).toHaveAttribute("sizes", sizes);
    expect(image?.getAttribute("srcset")).toContain("?size=48 48w");
  });

  it("does not apply photo variants to generated pictures", () => {
    const { container } = render(
      <AvatarIcon avatar="other" picture="lorelei:abc12345" small />,
    );
    expect(container.querySelector("img")).not.toHaveAttribute("srcset");
  });
});
