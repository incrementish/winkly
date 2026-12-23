import { Popover, PopoverButton, PopoverPanel } from "@headlessui/react";
import { SmilePlus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { emojiOptions } from "../emojiOptions";
import { FloatingPanel } from "../../ui/FloatingPanel/FloatingPanel";

export function ReactionPicker({
  selected,
  onToggle,
  tabIndex = -1,
}: {
  selected: string[];
  onToggle: (emoji: string) => void;
  tabIndex?: number;
}) {
  const { t } = useTranslation("prototype");
  return (
    <Popover>
      <PopoverButton
        className="grid size-reaction-button place-items-center rounded-full border-0 bg-transparent p-0 text-reaction! text-text-reaction-icon hover:bg-surface-selected data-open:bg-surface-selected"
        aria-label={t("chooseAnotherReaction")}
        tabIndex={tabIndex}
      >
        <SmilePlus size={18} aria-hidden="true" />
      </PopoverButton>
      <FloatingPanel>
        <PopoverPanel
          anchor="top start"
          className="reaction-picker grid grid-cols-reactions gap-0.5 overflow-auto rounded-xl border border-solid border-border-default bg-surface-raised p-1.5 shadow-menu"
          role="dialog"
          aria-label={t("chooseReaction")}
        >
          {({ close }) => (
            <>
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
            </>
          )}
        </PopoverPanel>
      </FloatingPanel>
    </Popover>
  );
}
