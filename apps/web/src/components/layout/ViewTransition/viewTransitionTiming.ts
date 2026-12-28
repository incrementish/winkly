export const VIEW_TRANSITION = { duration: 0.25, ease: "linear" } as const;
export const VIEW_TRANSITION_INCOMING_DELAY = 0;

export function setViewTransitionTiming() {
  document.documentElement.style.setProperty(
    "--view-transition-duration",
    `${VIEW_TRANSITION.duration}s`,
  );
  document.documentElement.style.setProperty(
    "--view-transition-incoming-delay",
    `${VIEW_TRANSITION_INCOMING_DELAY}s`,
  );
}
