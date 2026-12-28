import { expect, it } from "vitest";

import { slideAndFade } from "./viewTransitionTiming";

it("starts fading after sliding while ending both at the same time", () => {
  const { x, opacity } = slideAndFade({ duration: 2, ease: "easeOut" }, 1);

  expect(opacity.delay).toBeGreaterThan(x.delay);
  expect(opacity.delay + opacity.duration).toBeCloseTo(x.delay + x.duration);
});
