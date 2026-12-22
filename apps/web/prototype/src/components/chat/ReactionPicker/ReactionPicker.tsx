import { Popover, PopoverButton, PopoverPanel } from "@headlessui/react";
import { SmilePlus } from "lucide-react";
import { emojiOptions } from "../emojiOptions";

const buttonClass =
  "grid size-[30px] place-items-center rounded-full border-0 p-0 text-[17px]! text-[#e4e4e7] hover:bg-[#5a5a60]";

export function ReactionPicker({
  selected,
  onToggle,
  tabIndex = -1,
}: {
  selected: string[];
  onToggle: (emoji: string) => void;
  tabIndex?: number;
}) {
  return (
    <Popover>
      <PopoverButton
        className={`${buttonClass} bg-transparent data-open:bg-[#5a5a60]`}
        aria-label="Choose another reaction"
        tabIndex={tabIndex}
      >
        <SmilePlus size={18} aria-hidden="true" />
      </PopoverButton>
      <PopoverPanel
        anchor="top start"
        className="dropdown-panel reaction-picker grid grid-cols-[repeat(8,30px)] gap-0.5 overflow-auto rounded-xl border border-solid border-[#5a5a60] bg-[#38393b] p-1.5 shadow-[0_8px_24px_#0007]"
        role="dialog"
        aria-label="Choose a reaction"
      >
        {({ close }) => (
          <>
            {emojiOptions.map(([emoji, name]) => (
              <button
                key={name}
                type="button"
                className={`${buttonClass} ${selected.includes(emoji) ? "bg-[#5a5a60]" : "bg-transparent"}`}
                aria-label={`React with ${name}`}
                aria-pressed={selected.includes(emoji)}
                onClick={() => {
                  onToggle(emoji);
                  close();
                }}
              >
                {emoji}
              </button>
            ))}
          </>
        )}
      </PopoverPanel>
    </Popover>
  );
}
