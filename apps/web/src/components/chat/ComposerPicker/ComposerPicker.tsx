import {
  PopoverButton,
  PopoverPanel,
  Tab,
  TabGroup,
  TabList,
  TabPanel,
  TabPanels,
} from "@headlessui/react";
import {
  autoUpdate,
  offset,
  shift,
  size,
  useFloating,
} from "@floating-ui/react";
import clsx from "clsx";
import { Plus } from "lucide-react";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";

import { gifApiKey } from "../../../gifApi";
import { isTouchScreen } from "../../../touch";
import { composerIconButton, pickerPane } from "../../composerControls";
import { PANEL_HEIGHT, PANEL_SURFACE } from "../../dropdown";
import { EmojiPane } from "../../media/EmojiPane/EmojiPane";
import { FocusSearch } from "../../ui/FocusSearch/FocusSearch";
import { GifPane } from "../../media/GifPane/GifPane";
import { YouTubePane } from "../../media/YouTubePane/YouTubePane";
import { ReloadPopover } from "../../layout/ReloadMenu/ReloadMenu";
import { useReloadUiContext, type PickerTab } from "../../../reloadUi";

const TAB_CLASS =
  "relative px-3 py-2 text-sm font-medium text-neutral-400 outline-none hover:text-neutral-100 data-selected:text-neutral-100 data-selected:after:absolute data-selected:after:inset-x-3 data-selected:after:bottom-0 data-selected:after:h-0.5 data-selected:after:rounded data-selected:after:bg-indigo-400 focus-visible:outline-2 focus-visible:outline-indigo-400";

export function ComposerPicker({
  anchor,
  disabled,
  onEmoji,
  onGif,
  onYouTube,
  onClosed,
}: {
  anchor: HTMLFormElement | null;
  disabled: boolean;
  onEmoji: (emoji: string) => void;
  onGif: (url: string) => void;
  onYouTube: (url: string) => void;
  // After a choice: puts the cursor back in the message box. Not called on a phone, where that opens the keyboard.
  onClosed: () => void;
}) {
  const { t } = useTranslation();
  const withGifs = gifApiKey() !== undefined;
  const touch = isTouchScreen();
  const ui = useReloadUiContext();
  const tabs: PickerTab[] = [
    ...(!touch ? ["emoji" as const] : []),
    ...(withGifs ? ["gifs" as const] : []),
    "youtube",
  ];
  const selected = Math.max(
    0,
    tabs.indexOf(ui?.picker ?? tabs[0] ?? "youtube"),
  );
  useEffect(() => {
    if (ui?.menu !== "attachments") return;
    if ((ui.picker === "emoji" && touch) || (ui.picker === "gifs" && !withGifs))
      ui.setPicker(touch ? (withGifs ? "gifs" : "youtube") : "emoji");
  }, [ui, touch, withGifs]);
  const label = t("picker.open");
  const { refs, floatingStyles } = useFloating({
    elements: { reference: anchor },
    placement: "top-start",
    whileElementsMounted: autoUpdate,
    middleware: [
      offset(8),
      shift({ padding: 0 }),
      size({
        padding: 16,
        apply({ availableHeight, elements }) {
          const referenceTop = elements.reference.getBoundingClientRect().top;
          elements.floating.style.maxHeight = `max(0px, min(${availableHeight}px, calc(${referenceTop}px - var(--header-height, 0px) - 1rem)))`;
        },
      }),
    ],
  });

  return (
    <ReloadPopover name="attachments" className="shrink-0">
      <PopoverButton
        disabled={disabled}
        aria-label={label}
        title={label}
        className={composerIconButton}
      >
        <Plus aria-hidden="true" className="h-5 w-5" />
      </PopoverButton>
      <PopoverPanel
        ref={refs.setFloating}
        style={floatingStyles}
        portal
        role="dialog"
        aria-label={label}
        focus={!touch && !ui?.picker}
        className={`picker z-40 flex ${PANEL_HEIGHT} w-[min(22rem,calc(100vw-2rem))] flex-col ${PANEL_SURFACE}`}
      >
        {({ close }) => {
          // Closing hands focus back to the button; the box takes it from there once that has happened.
          const done = () => {
            close();
            if (touch) return;

            requestAnimationFrame(() => requestAnimationFrame(onClosed));
          };

          return (
            <TabGroup
              className={pickerPane}
              selectedIndex={ui ? selected : undefined}
              onChange={(index) => ui?.setPicker(tabs[index] ?? "youtube")}
            >
              <FocusSearch />
              <TabList
                className="flex shrink-0 border-b border-neutral-800 px-1"
                onKeyDown={(event) => {
                  if (event.key !== "ArrowDown") return;

                  // From a tab into the search box of the pane it shows.
                  event.preventDefault();
                  event.currentTarget.parentElement
                    ?.querySelector<HTMLElement>('[role="tabpanel"] input')
                    ?.focus();
                }}
              >
                {!touch && (
                  <Tab className={TAB_CLASS}>{t("picker.tabEmoji")}</Tab>
                )}
                {withGifs && (
                  <Tab className={TAB_CLASS}>{t("picker.tabGifs")}</Tab>
                )}
                <Tab className={TAB_CLASS}>YouTube</Tab>
              </TabList>
              <TabPanels className={clsx(pickerPane, "p-3")}>
                {!touch && (
                  <TabPanel tabIndex={-1} className={pickerPane}>
                    <EmojiPane
                      onPick={(emoji) => {
                        onEmoji(emoji);
                        done();
                      }}
                    />
                  </TabPanel>
                )}
                {withGifs && (
                  <TabPanel tabIndex={-1} className={pickerPane}>
                    <GifPane
                      onPick={(url) => {
                        onGif(url);
                        done();
                      }}
                    />
                  </TabPanel>
                )}
                <TabPanel tabIndex={-1} className={pickerPane}>
                  <YouTubePane
                    onPick={(url) => {
                      onYouTube(url);
                      done();
                    }}
                  />
                </TabPanel>
              </TabPanels>
            </TabGroup>
          );
        }}
      </PopoverPanel>
    </ReloadPopover>
  );
}
