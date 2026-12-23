import { useState } from "react";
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
import { useTranslation } from "react-i18next";
import { ScrollArea } from "../../layout/ScrollArea/ScrollArea";
import { emojiOptions } from "../emojiOptions";
import { FloatingPanel } from "../../ui/FloatingPanel/FloatingPanel";

const gifExamples = ["hello", "happyDance", "highFive", "thankYou"] as const;
export function AttachmentPicker({
  onEmoji,
}: {
  onEmoji: (emoji: string) => void;
}) {
  const { t } = useTranslation("prototype");
  const [emojiQuery, setEmojiQuery] = useState("");
  const [gifQuery, setGifQuery] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const emojis = emojiOptions.filter(([, name]) =>
    t(`emojiNames.${name}`)
      .toLocaleLowerCase()
      .includes(emojiQuery.trim().toLocaleLowerCase()),
  );
  const gifs = gifExamples.filter((name) =>
    t(`gifExamples.${name}`)
      .toLocaleLowerCase()
      .includes(gifQuery.trim().toLocaleLowerCase()),
  );

  return (
    <Popover className="attachment-picker relative shrink-0">
      <PopoverButton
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
          onKeyDown={(event) => {
            if (
              event.key === "Enter" &&
              event.target instanceof HTMLInputElement
            ) {
              event.preventDefault();
            }
          }}
        >
          {({ close }) => (
            <TabGroup className="flex h-full min-h-0 flex-1 flex-col">
              <TabList
                className="flex shrink-0 gap-1 border-0 border-b border-solid border-border-shell px-inline"
                aria-label={t("attachmentType")}
              >
                {(["emoji", "image", "gif", "youtube"] as const).map(
                  (label) => (
                    <Tab
                      key={label}
                      className="border-0 border-b-2 border-solid border-transparent bg-transparent px-2.5 pt-inset-top pb-inline-loose text-label! font-tab! text-text-muted data-selected:border-accent data-selected:text-white"
                    >
                      {t(label)}
                    </Tab>
                  ),
                )}
              </TabList>
              <TabPanels className="flex min-h-0 flex-1 flex-col">
                <TabPanel className="flex min-h-0 flex-1 flex-col gap-2.5 p-3">
                  <label className="sr-only" htmlFor="emoji-search">
                    {t("searchEmoji")}
                  </label>
                  <input
                    id="emoji-search"
                    className="h-control w-full min-w-0 shrink-0 rounded-option border border-solid border-border-default bg-surface-canvas px-inline-loose text-label! text-text-primary placeholder:text-text-caption"
                    type="search"
                    value={emojiQuery}
                    onChange={(event) => setEmojiQuery(event.target.value)}
                    placeholder={t("searchEmoji")}
                  />
                  <ScrollArea className="emoji-grid min-h-0 flex-1 overflow-y-auto [&_.scroll-content]:grid [&_.scroll-content]:grid-cols-8 [&_.scroll-content]:content-start">
                    {emojis.map(([emoji, name]) => (
                      <button
                        key={name}
                        type="button"
                        className="grid aspect-square min-w-0 place-items-center rounded-md border-0 bg-transparent p-0 text-emoji! hover:bg-surface-emoji-hover focus-visible:bg-surface-emoji-hover"
                        aria-label={t("addEmoji", {
                          name: t(`emojiNames.${name}`),
                        })}
                        onClick={() => {
                          onEmoji(emoji);
                          close();
                        }}
                      >
                        {emoji}
                      </button>
                    ))}
                    {emojis.length === 0 && (
                      <p className="col-span-full py-3 text-label text-text-muted">
                        {t("noEmoji")}
                      </p>
                    )}
                  </ScrollArea>
                </TabPanel>
                <TabPanel className="flex min-h-0 flex-1 flex-col gap-2.5 p-3">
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
                <TabPanel className="flex min-h-0 flex-1 flex-col gap-2.5 p-3">
                  <label className="sr-only" htmlFor="gif-search">
                    {t("searchGifs")}
                  </label>
                  <input
                    id="gif-search"
                    className="h-control w-full min-w-0 shrink-0 rounded-option border border-solid border-border-default bg-surface-canvas px-inline-loose text-label! text-text-primary placeholder:text-text-caption"
                    type="search"
                    value={gifQuery}
                    onChange={(event) => setGifQuery(event.target.value)}
                    placeholder={t("searchGifs")}
                  />
                  <ScrollArea
                    className="gif-grid min-h-0 flex-1 overflow-y-auto [&_.scroll-content]:grid [&_.scroll-content]:grid-cols-2 [&_.scroll-content]:gap-2"
                    aria-label={t("gifs")}
                  >
                    {gifs.map((name) => (
                      <div
                        key={name}
                        className="grid min-h-gif-tile place-items-center rounded-lg p-2.5 text-center text-body font-bold text-white nth-[4n+1]:bg-gif-plum nth-[4n+2]:bg-gif-rose nth-[4n+3]:bg-gif-teal nth-[4n+4]:bg-gif-slate"
                      >
                        {t(`gifExamples.${name}`)}
                      </div>
                    ))}
                    {gifs.length === 0 && (
                      <p className="col-span-full py-3 text-label text-text-muted">
                        {t("noGifs")}
                      </p>
                    )}
                  </ScrollArea>
                </TabPanel>
                <TabPanel className="flex min-h-0 flex-1 flex-col gap-2.5 p-3">
                  <label
                    className="text-label text-text-subtle"
                    htmlFor="video-url"
                  >
                    {t("youtubeLink")}
                  </label>
                  <input
                    id="video-url"
                    className="h-control w-full min-w-0 shrink-0 rounded-option border border-solid border-border-default bg-surface-canvas px-inline-loose text-label! text-text-primary placeholder:text-text-caption"
                    type="text"
                    inputMode="url"
                    value={videoUrl}
                    onChange={(event) => setVideoUrl(event.target.value)}
                    placeholder={t("youtubeExampleUrl")}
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
