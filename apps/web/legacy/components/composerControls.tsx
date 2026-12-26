// The label controls used alongside the composer.
export const composerButton =
  "flex h-9 items-center text-neutral-400 outline-none hover:bg-neutral-800 hover:text-neutral-100 focus-visible:bg-neutral-800 focus-visible:text-neutral-100 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-indigo-400 data-open:bg-neutral-800 data-open:text-neutral-100 disabled:opacity-50 disabled:hover:bg-transparent disabled:hover:text-neutral-400";

// A button that is only an icon.
export const composerIconButton =
  "grid size-control shrink-0 place-items-center rounded-full border-0 bg-transparent p-0 text-attachment-accent outline-none hover:bg-surface-active focus-visible:outline-2 focus-visible:outline-focus-ring data-open:bg-surface-active disabled:opacity-50";

// A pane of the emoji and GIF picker, filling what is left of its panel.
export const pickerPane = "picker-fill flex flex-col";

export function ComposerSeparator() {
  return (
    <span
      aria-hidden="true"
      className="w-px shrink-0 self-stretch bg-neutral-700"
    />
  );
}
