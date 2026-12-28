export const VIEW_FADE_DELAY_FRACTION = 0.15;

export function slideAndFade(
  transition: { duration: number; ease: "easeOut" },
  delay = 0,
) {
  const fadeDelay = transition.duration * VIEW_FADE_DELAY_FRACTION;
  return {
    x: { ...transition, delay },
    opacity: {
      ...transition,
      delay: delay + fadeDelay,
      duration: transition.duration - fadeDelay,
    },
  };
}
