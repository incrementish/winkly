import { Megaphone, Send } from "lucide-react";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useState,
  type SubmitEvent,
  type ReactNode,
} from "react";
import { useTranslation } from "react-i18next";

import type { Partner } from "../../../chat/direct";
import type { useComposer } from "../../../chat/useComposer";
import type { TypingApi } from "../../../chat/useTyping";
import { ComposerPicker } from "../ComposerPicker/ComposerPicker";
import { composerIconButton, ComposerSeparator } from "../../composerControls";
import { IdleWarning } from "../../notifications/IdleWarning/IdleWarning";
import { MessageInput } from "../MessageInput/MessageInput";
import { ScrollToEnd } from "../ScrollToEnd/ScrollToEnd";
import { SendModeMenu } from "../SendModeMenu/SendModeMenu";
import { ComposerFrame } from "../../../../components/chat/MessageComposer/ComposerFrame";

interface ComposerBarProps {
  composer: ReturnType<typeof useComposer>;
  // The box's id, which is also the one the composer was made for.
  id: string;
  label: string;
  descriptionId?: string;
  sendLabel?: string;
  placeholder: string;
  // Turns off the box, the picker and the send button.
  disabled: boolean;
  textOnly?: boolean;
  onSubmit: (event: SubmitEvent) => void;
  // When the guest is disconnected for doing nothing, once they have been warned; shown right above the box.
  idleDeadline?: number | null;
  // Who an "@" in the message can name; without it, an "@" is just a character.
  mentionable?: Partner[];
  // Above the bar's controls: what went wrong with the last send.
  alert?: ReactNode;
  // Notes above the form.
  above?: ReactNode;
  // For a moderator: what is written can go out as an announcement, which the send button then says, and a menu beside
  // it chooses between that and a message.
  announce?: { active: boolean; onChange: (active: boolean) => void };
  // In place of the picker and the send button.
  actions?: ReactNode;
  typing?: {
    update: TypingApi["update"];
    toGuestId?: string;
    enabled?: boolean;
  };
}

// The bar kept at the bottom of the window in a room and in a private conversation: what is being written and the way
// to send it.
export function ComposerBar({
  composer,
  id,
  label,
  descriptionId,
  sendLabel,
  placeholder,
  disabled,
  textOnly = false,
  onSubmit,
  idleDeadline,
  mentionable,
  alert,
  above,
  announce,
  actions,
  typing,
}: ComposerBarProps) {
  const { t } = useTranslation();
  const [anchor, setAnchor] = useState<HTMLFormElement | null>(null);
  const updateTyping = typing?.update;
  const toGuestId = typing?.toGuestId;
  const typingEnabled = !!typing && typing.enabled !== false && !disabled;
  const reportTyping = useCallback(
    (active: boolean) => {
      if (typingEnabled) updateTyping?.(active, toGuestId);
    },
    [typingEnabled, updateTyping, toGuestId],
  );
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) reportTyping(false);
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      reportTyping(false);
    };
  }, [reportTyping]);
  useLayoutEffect(() => {
    if (!anchor) return;
    const measure = () => {
      const form = Array.from(
        document.querySelectorAll<HTMLFormElement>("form[data-composer]"),
      ).find((element) => element.getBoundingClientRect().height > 0);
      if (form) {
        document.documentElement.style.setProperty(
          "--composer-top",
          `${form.getBoundingClientRect().top}px`,
        );
        document.documentElement.style.setProperty(
          "--composer-surface-top",
          `${form.parentElement?.getBoundingClientRect().top ?? form.getBoundingClientRect().top}px`,
        );
      } else {
        document.documentElement.style.removeProperty("--composer-top");
        document.documentElement.style.removeProperty("--composer-surface-top");
      }
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(anchor);
    if (anchor.parentElement) observer.observe(anchor.parentElement);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
      queueMicrotask(measure);
    };
  }, [anchor]);

  return (
    <div className="composer-surface relative z-20 min-h-conversation-footer border-t border-solid border-border-divider bg-surface-raised py-4">
      <ScrollToEnd />
      <div className="mb-2 empty:hidden">{alert}</div>
      <div className="mb-2 empty:hidden">
        {idleDeadline != null && <IdleWarning deadline={idleDeadline} />}
      </div>
      <div className="mb-2 flex min-h-8 min-w-0 flex-col justify-center">
        {above}
      </div>

      <ComposerFrame border={false} inset={false}>
        <form
          ref={setAnchor}
          noValidate
          data-composer
          onSubmit={(event) => {
            reportTyping(false);
            onSubmit(event);
          }}
          className="relative"
        >
          <div
            onClick={(event) => {
              if (
                event.target === event.currentTarget ||
                (event.target instanceof HTMLElement &&
                  event.target.dataset.controls)
              ) {
                document.getElementById(id)?.focus({ preventScroll: true });
              }
            }}
            onKeyDown={(event) => {
              // Escape in the box goes back to the messages, to the one that was last focused or else the newest.
              if (
                event.key === "Escape" &&
                !event.defaultPrevented &&
                event.target === document.getElementById(id) &&
                !event.nativeEvent.isComposing
              ) {
                document
                  .querySelector<HTMLElement>(
                    '[role="log"] [data-nav-id][tabindex="0"]',
                  )
                  ?.focus();
              }
            }}
            className="relative w-full max-h-[calc(5*1.5rem+1rem+2px+2*var(--spacing-focus-ring))] cursor-text overflow-y-auto p-focus-ring has-[[data-type=gif]]:max-h-[calc(min(20rem,50dvh)+2*var(--spacing-focus-ring))] has-[[data-type=youtube]]:max-h-[calc(min(20rem,50dvh)+2*var(--spacing-focus-ring))]"
          >
            <div className="flex min-w-0 items-end gap-2">
              <label id={`${id}-label`} className="sr-only">
                {label}
              </label>
              {!actions && !textOnly && (
                <div
                  data-controls
                  className="sticky bottom-0 flex shrink-0 cursor-default items-center self-end"
                >
                  <ComposerPicker
                    anchor={anchor}
                    disabled={disabled}
                    onEmoji={composer.addEmoji}
                    onGif={composer.addGif}
                    onYouTube={composer.addYouTube}
                    onClosed={composer.focusBox}
                  />
                </div>
              )}
              <div
                data-controls
                className="composer-focus min-h-control min-w-0 flex-1 rounded-composer bg-surface-hover"
              >
                <MessageInput
                  id={id}
                  labelledBy={`${id}-label`}
                  describedBy={descriptionId}
                  composer={composer}
                  placeholder={placeholder}
                  disabled={disabled}
                  people={mentionable}
                  onTyping={reportTyping}
                  anchor={anchor}
                />
              </div>
              <div
                data-controls
                className="sticky bottom-0 flex shrink-0 cursor-default items-center self-end"
              >
                {actions ?? (
                  <>
                    <button
                      key="send"
                      type="submit"
                      disabled={
                        disabled ||
                        composer.message.length > composer.max ||
                        !(announce?.active
                          ? composer.text.trim()
                          : composer.message)
                      }
                      aria-label={
                        sendLabel ??
                        t(announce?.active ? "announcement.send" : "room.send")
                      }
                      className={`${composerIconButton} ${
                        announce?.active
                          ? "enabled:text-green-400 enabled:hover:text-green-300"
                          : "enabled:text-attachment-accent"
                      }`}
                    >
                      {announce?.active ? (
                        <Megaphone aria-hidden="true" className="h-5 w-5" />
                      ) : (
                        <Send aria-hidden="true" className="h-5 w-5" />
                      )}
                    </button>
                    {announce && (
                      <>
                        <ComposerSeparator />
                        <SendModeMenu
                          anchor={anchor}
                          announce={announce.active}
                          disabled={disabled}
                          onChange={announce.onChange}
                        />
                      </>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        </form>
      </ComposerFrame>
    </div>
  );
}
