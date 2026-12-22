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
import { ScrollArea } from "../../layout/ScrollArea/ScrollArea";
import { emojiOptions } from "../emojiOptions";

const gifExamples = ["Hello!", "Happy dance", "High five", "Thank you"];
const gifColors = [
  "bg-[#63577d]",
  "bg-[#876471]",
  "bg-[#567b77]",
  "bg-[#6a7390]",
];
const panelClass = "flex min-h-0 flex-1 flex-col gap-2.5 p-3";
const inputClass =
  "h-[38px] w-full min-w-0 shrink-0 rounded-[7px] border border-solid border-[#5a5a60] bg-[#252628] px-[11px] text-[13px]! text-[#f3f3f4] placeholder:text-[#a7a8ac]";

export function AttachmentPicker({
  onEmoji,
}: {
  onEmoji: (emoji: string) => void;
}) {
  const [emojiQuery, setEmojiQuery] = useState("");
  const [gifQuery, setGifQuery] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const emojis = emojiOptions.filter(([, name]) =>
    name.toLowerCase().includes(emojiQuery.trim().toLowerCase()),
  );
  const gifs = gifExamples.filter((name) =>
    name.toLowerCase().includes(gifQuery.trim().toLowerCase()),
  );

  return (
    <Popover className="attachment-picker relative shrink-0">
      <PopoverButton
        className="attachment-button grid size-[38px] place-items-center rounded-full border-0 bg-transparent p-0 text-[#46adff] hover:bg-[#626368] data-open:bg-[#626368]"
        aria-label="Add attachments"
      >
        <Plus size={21} aria-hidden="true" />
      </PopoverButton>
      <PopoverPanel
        anchor="top start"
        className="dropdown-panel attachment-panel h-[min(360px,calc(100dvh-160px))] w-[min(352px,calc(100vw-32px))] overflow-hidden rounded-xl border border-solid border-[#5a5a60] bg-[#303234] shadow-[0_10px_30px_#0005]"
        role="dialog"
        aria-label="Add attachments"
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
              className="flex shrink-0 gap-1 border-0 border-b border-solid border-[#494a4d] px-[9px]"
              aria-label="Attachment type"
            >
              {["Emoji", "Image", "GIF", "YouTube"].map((label) => (
                <Tab
                  key={label}
                  className="border-0 border-b-2 border-solid border-transparent bg-transparent px-2.5 pt-[13px] pb-[11px] text-[13px]! font-[650]! text-[#b9babe] data-selected:border-[#b6a8ff] data-selected:text-white"
                >
                  {label}
                </Tab>
              ))}
            </TabList>
            <TabPanels className="flex min-h-0 flex-1 flex-col">
              <TabPanel className={panelClass}>
                <label className="sr-only" htmlFor="emoji-search">
                  Search emoji
                </label>
                <input
                  id="emoji-search"
                  className={inputClass}
                  type="search"
                  value={emojiQuery}
                  onChange={(event) => setEmojiQuery(event.target.value)}
                  placeholder="Search emoji"
                />
                <ScrollArea className="emoji-grid min-h-0 flex-1 overflow-y-auto [&_.scroll-content]:grid [&_.scroll-content]:grid-cols-8 [&_.scroll-content]:content-start">
                  {emojis.map(([emoji, name]) => (
                    <button
                      key={name}
                      type="button"
                      className="grid aspect-square min-w-0 place-items-center rounded-md border-0 bg-transparent p-0 text-[22px]! hover:bg-[#4a4b4e] focus-visible:bg-[#4a4b4e]"
                      aria-label={`Add ${name}`}
                      onClick={() => {
                        onEmoji(emoji);
                        close();
                      }}
                    >
                      {emoji}
                    </button>
                  ))}
                  {emojis.length === 0 && (
                    <p className="col-span-full py-3 text-[13px] text-[#b9babe]">
                      No emoji found.
                    </p>
                  )}
                </ScrollArea>
              </TabPanel>
              <TabPanel className={panelClass}>
                <button
                  type="button"
                  className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-[#77787e] bg-[#292a2d] p-4 text-center text-[#f3f3f4] hover:border-[#b6a8ff] hover:bg-[#36353d]"
                >
                  <ImagePlus
                    size={32}
                    className="text-[#b6a8ff]"
                    aria-hidden="true"
                  />
                  <strong className="text-[14px]">Drag an image here</strong>
                  <span className="text-[13px] text-[#b9babe]">
                    or click to choose a file
                  </span>
                </button>
              </TabPanel>
              <TabPanel className={panelClass}>
                <label className="sr-only" htmlFor="gif-search">
                  Search GIFs
                </label>
                <input
                  id="gif-search"
                  className={inputClass}
                  type="search"
                  value={gifQuery}
                  onChange={(event) => setGifQuery(event.target.value)}
                  placeholder="Search GIFs"
                />
                <ScrollArea
                  className="gif-grid min-h-0 flex-1 overflow-y-auto [&_.scroll-content]:grid [&_.scroll-content]:grid-cols-2 [&_.scroll-content]:gap-2"
                  aria-label="GIFs"
                >
                  {gifs.map((name, index) => (
                    <div
                      key={name}
                      className={`grid min-h-[82px] place-items-center rounded-lg p-2.5 text-center text-[14px] font-bold text-white ${gifColors[index % 4]}`}
                    >
                      {name}
                    </div>
                  ))}
                  {gifs.length === 0 && (
                    <p className="col-span-full py-3 text-[13px] text-[#b9babe]">
                      No GIFs found.
                    </p>
                  )}
                </ScrollArea>
              </TabPanel>
              <TabPanel className={panelClass}>
                <label
                  className="text-[13px] text-[#d0d0d2]"
                  htmlFor="video-url"
                >
                  YouTube link
                </label>
                <input
                  id="video-url"
                  className={inputClass}
                  type="text"
                  inputMode="url"
                  value={videoUrl}
                  onChange={(event) => setVideoUrl(event.target.value)}
                  placeholder="https://www.youtube.com/watch?v=..."
                />
              </TabPanel>
            </TabPanels>
          </TabGroup>
        )}
      </PopoverPanel>
    </Popover>
  );
}
