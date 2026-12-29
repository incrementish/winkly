import {
  Popover,
  PopoverButton,
  PopoverPanel,
  Tab,
  TabGroup,
  TabList,
  TabPanel,
  TabPanels,
} from "@headlessui/react";
import { ImagePlus, Plus } from "lucide-react";
import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { EmojiPane } from "../../../src/components/media/EmojiPane/EmojiPane";
import { GifPane } from "../../../src/components/media/GifPane/GifPane";
import { YouTubePane } from "../../../src/components/media/YouTubePane/YouTubePane";
import { gifApiKey } from "../../../src/gifApi";
import { FloatingPanel } from "../../ui/FloatingPanel/FloatingPanel";
import "./AttachmentPicker.css";

export function AttachmentPicker({
  onEmoji,
  onGif,
  onYouTube,
  disabled = false,
  allowImages = true,
}: {
  onEmoji: (emoji: string) => void;
  onGif: (url: string) => void;
  onYouTube: (url: string) => void;
  disabled?: boolean;
  allowImages?: boolean;
}) {
  const { t } = useTranslation("prototype");
  const buttonRef = useRef<HTMLButtonElement>(null);
  const withGifs = !!gifApiKey();
  const tabs = [
    "emoji",
    ...(allowImages ? ["image"] : []),
    ...(withGifs ? ["gif"] : []),
    "youtube",
  ];

  return (
    <Popover className="attachment-picker relative shrink-0">
      <PopoverButton
        ref={buttonRef}
        disabled={disabled}
        className="attachment-button grid size-control place-items-center rounded-full border-0 bg-transparent p-0 text-attachment-accent hover:bg-surface-active data-open:bg-surface-active"
        aria-label={t("addAttachments")}
      >
        <Plus size={21} aria-hidden="true" />
      </PopoverButton>
      <FloatingPanel>
        <PopoverPanel
          anchor="top start"
          className="attachment-panel h-attachment-panel-height w-attachment-panel-width overflow-hidden rounded-xl border border-solid border-border-default bg-surface-base shadow-attachment"
          role="dialog"
          aria-label={t("addAttachments")}
          focus
          onKeyDown={(event) => {
            if (
              event.key === "Enter" &&
              event.target instanceof HTMLInputElement
            )
              event.preventDefault();
          }}
        >
          {({ close }) => (
            <TabGroup
              className="flex h-full min-h-0 flex-1 flex-col"
              onKeyDownCapture={(event) => {
                if (event.key === "Escape" && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  event.stopPropagation();
                  close();
                  // The panel unmounting mid-focus-change cancels close()'s own refocus.
                  requestAnimationFrame(() => buttonRef.current?.focus());
                }
              }}
            >
              <TabList
                className="flex shrink-0 gap-1 border-0 border-b border-solid border-border-shell px-inline"
                aria-label={t("attachmentType")}
              >
                {tabs.map((label) => (
                  <Tab
                    key={label}
                    className="flex-1 border-0 border-b-2 border-solid border-transparent bg-transparent py-inline-loose text-label! font-tab! text-text-muted hover:bg-surface-active hover:text-white focus-visible:-outline-offset-2! data-selected:border-accent data-selected:text-white"
                  >
                    {t(label)}
                  </Tab>
                ))}
              </TabList>
              <TabPanels className="flex min-h-0 flex-1 flex-col [&_input]:border-border-default [&_input]:bg-surface-canvas [&_input]:text-text-primary [&_.picker-fill]:min-h-0 [&_.picker-fill]:flex-1 [&_.picker-list]:min-h-0 [&_.picker-list]:flex-1 [&_.picker-list]:overflow-y-auto [&_.picker-list_ul]:m-0 [&_.picker-list_ul]:list-none [&_.picker-list_ul]:p-0 [&_.picker-list_li_button]:border-0 [&_.picker-list_li_button]:p-0 [&_.emoji-pane_button]:border-0 [&_.emoji-pane_button]:bg-transparent [&_.emoji-pane_button]:p-0 [&_.emoji-pane_button:hover]:bg-surface-emoji-hover">
                <TabPanel
                  tabIndex={-1}
                  className="flex min-h-0 flex-1 flex-col"
                >
                  <EmojiPane
                    autoFocusSearch={false}
                    onPick={(emoji) => {
                      onEmoji(emoji);
                      close();
                    }}
                  />
                </TabPanel>
                {allowImages && (
                  <TabPanel
                    tabIndex={-1}
                    className="flex min-h-0 flex-1 flex-col gap-2.5 p-3"
                  >
                    <button
                      type="button"
                      className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border-dropzone bg-surface-dropzone p-4 text-center text-text-primary hover:border-accent hover:bg-surface-dropzone-hover"
                    >
                      <ImagePlus
                        size={32}
                        className="text-accent"
                        aria-hidden="true"
                      />
                      <strong className="text-body">{t("dragImage")}</strong>
                      <span className="text-label text-text-muted">
                        {t("chooseImage")}
                      </span>
                    </button>
                  </TabPanel>
                )}
                {withGifs && (
                  <TabPanel
                    tabIndex={-1}
                    className="flex min-h-0 flex-1 flex-col"
                  >
                    <GifPane
                      onPick={(url) => {
                        onGif(url);
                        close();
                      }}
                    />
                  </TabPanel>
                )}
                <TabPanel
                  tabIndex={-1}
                  className="flex min-h-0 flex-1 flex-col [&_button]:border-0 [&_button]:p-0"
                >
                  <YouTubePane
                    onPick={(url) => {
                      onYouTube(url);
                      close();
                    }}
                  />
                </TabPanel>
              </TabPanels>
            </TabGroup>
          )}
        </PopoverPanel>
      </FloatingPanel>
    </Popover>
  );
}
