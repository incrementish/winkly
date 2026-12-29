import { Popover, PopoverButton, PopoverPanel } from "@headlessui/react";
import { SmilePlus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { emojiOptions } from "../emojiOptions";
import { FloatingPanel } from "../../ui/FloatingPanel/FloatingPanel";
import { ScrollArea } from "../../layout/ScrollArea/ScrollArea";

export function ReactionPicker({
  selected,
  onToggle,
  tabIndex = -1,
  disabled = false,
}: {
  selected: string[];
  onToggle: (emoji: string) => void;
  tabIndex?: number;
  disabled?: boolean;
}) {
  const { t } = useTranslation("prototype");
  return (
    <Popover>
      <PopoverButton
        className="grid size-reaction-button place-items-center rounded-full border-0 bg-transparent p-0 text-reaction! text-text-reaction-icon hover:bg-surface-selected data-open:bg-surface-selected"
        aria-label={t("chooseAnotherReaction")}
        tabIndex={tabIndex}
        disabled={disabled}
      >
        <SmilePlus size={18} aria-hidden="true" />
      </PopoverButton>
      <FloatingPanel>
        <PopoverPanel
          anchor="top start"
          className="reaction-picker flex flex-col overflow-hidden rounded-xl border border-solid border-border-default bg-surface-raised shadow-menu"
          role="dialog"
          aria-label={t("chooseReaction")}
        >
          {({ close }) => (
            <ScrollArea className="scroll-inset min-h-0 overflow-y-auto [--scroll-inset:1.125rem] [&>.scroll-content]:grid [&>.scroll-content]:grid-cols-reactions [&>.scroll-content]:gap-0.5 [&>.scroll-content]:p-1.5">
              {emojiOptions.map(([emoji, name]) => (
                <button
                  key={name}
                  type="button"
                  className={`grid size-reaction-button place-items-center rounded-full border-0 p-0 text-reaction! text-text-reaction-icon hover:bg-surface-selected ${selected.includes(emoji) ? "bg-surface-selected" : "bg-transparent"}`}
                  aria-label={t("reactWith", { name: t(`emojiNames.${name}`) })}
                  aria-pressed={selected.includes(emoji)}
                  onClick={() => {
                    onToggle(emoji);
                    close();
                  }}
                >
                  {emoji}
                </button>
              ))}
            </ScrollArea>
          )}
        </PopoverPanel>
      </FloatingPanel>
    </Popover>
  );
}
