import {
  DialogTitle,
  Listbox,
  ListboxButton,
  ListboxOption,
  ListboxOptions,
} from "@headlessui/react";
import { DK, GB } from "country-flag-icons/react/3x2";
import {
  Check,
  ChevronDown,
  Globe2,
  MessageSquare,
  Play,
  Volume1,
  Volume2,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  NOTIFICATION_KINDS,
  NOTIFICATION_SOUNDS,
  notificationChannel,
  type NotificationChannel,
  type NotificationKind,
  type NotificationSoundId,
} from "../../../../../../../shared/notificationPreferences.mjs";
import { playNotificationSound } from "../../../../../legacy/notificationSound";
import type { useNotificationPreferences } from "../../../../../legacy/useNotificationPreferences";
import { LANGUAGES, setLanguage } from "../../../i18n";
import { DialogClose, DialogFrame } from "../../layout/DialogFrame/DialogFrame";
import { ScrollArea } from "../../layout/ScrollArea/ScrollArea";

const FLAGS = { en: GB, da: DK };

export function SettingsDialog({
  onClose,
  movements,
  notifications,
}: {
  onClose: () => void;
  movements: { checked: boolean; onChange: (checked: boolean) => void };
  notifications: Pick<
    ReturnType<typeof useNotificationPreferences>,
    "value" | "change" | "status" | "retry"
  >;
}) {
  const { t, i18n } = useTranslation("prototype");
  const { value, change, status, retry } = notifications;
  const percent = Math.round(value.volume * 100);
  const disabled = status === "loading" || status === "load-error";
  const updateChannel = (
    kind: NotificationKind,
    channel: NotificationChannel,
  ) =>
    change(
      kind === "private"
        ? { ...value, enabled: channel.enabled, sound: channel.sound }
        : { ...value, [kind]: channel },
    );

  return (
    <DialogFrame
      open
      onClose={onClose}
      panelClassName="w-dialog-settings text-left"
    >
      <DialogClose />
      <DialogTitle className="pr-10 text-section-title">
        {t("settings")}
      </DialogTitle>
      <div className="mt-5 divide-y divide-border-divider">
        <section className="space-y-4 pb-5">
          <h3 className="flex items-center gap-2 text-body font-bold">
            <Globe2 size={16} className="text-text-muted" aria-hidden="true" />
            {t("settings.general", { ns: "media" })}
          </h3>
          <fieldset className="min-w-0 border-0 p-0">
            <legend className="mb-2 text-label text-text-muted">
              {t("language")}
            </legend>
            <div className="grid grid-cols-2 gap-2">
              {LANGUAGES.map(({ code, labelKey }) => {
                const Flag = FLAGS[code];
                return (
                  <label key={code} className="min-w-0 cursor-pointer">
                    <input
                      type="radio"
                      name="settings-language"
                      value={code}
                      checked={i18n.resolvedLanguage === code}
                      onChange={() => setLanguage(code)}
                      className="peer sr-only"
                    />
                    <span className="flex min-h-11 items-center justify-center gap-2 rounded-option border border-solid border-border-default px-2 py-2 text-body peer-checked:border-focus-ring peer-checked:bg-surface-tab-selected peer-focus-visible:outline-2 peer-focus-visible:outline-focus-ring">
                      <Flag
                        aria-hidden="true"
                        className="h-3 w-5 shrink-0 rounded-sm"
                      />
                      {t(labelKey)}
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        </section>
        <section className="space-y-3 py-5">
          <h3 className="flex items-center gap-2 text-body font-bold">
            <MessageSquare
              size={16}
              className="text-text-muted"
              aria-hidden="true"
            />
            {t("settings.activity", { ns: "media" })}
          </h3>
          <label className="flex cursor-pointer items-start gap-3 rounded-option px-2 py-2 text-body hover:bg-surface-hover">
            <input
              type="checkbox"
              className="mt-0.5 size-4 shrink-0 accent-focus-ring"
              checked={movements.checked}
              onChange={(event) => movements.onChange(event.target.checked)}
            />
            {t("room.showMovements", { ns: "media" })}
          </label>
        </section>
        <section className="space-y-4 pt-5">
          <h3 className="flex items-center gap-2 text-body font-bold">
            <Volume2 size={16} className="text-text-muted" aria-hidden="true" />
            {t("notifications.title", { ns: "media" })}
          </h3>
          <fieldset
            disabled={disabled}
            className="min-w-0 space-y-4 border-0 p-0 disabled:opacity-50"
          >
            <div className="divide-y divide-border-divider">
              {NOTIFICATION_KINDS.map((kind) => {
                const channel = notificationChannel(value, kind);
                const label = t(
                  kind === "private"
                    ? "notifications.enabled"
                    : `notifications.${kind}`,
                  { ns: "media" },
                );
                const previewLabel =
                  kind === "private"
                    ? t("notifications.preview", { ns: "media" })
                    : t("notifications.previewCategory", {
                        ns: "media",
                        category: label,
                      });
                return (
                  <div
                    key={kind}
                    className="grid grid-cols-1 items-center gap-2 py-3 first:pt-0 sm:grid-cols-3 sm:gap-3"
                  >
                    <label className="flex cursor-pointer items-center gap-3 rounded-option px-2 py-2 text-body hover:bg-surface-hover sm:col-span-2">
                      <input
                        type="checkbox"
                        checked={channel.enabled}
                        onChange={(event) =>
                          updateChannel(kind, {
                            ...channel,
                            enabled: event.target.checked,
                          })
                        }
                        className="size-4 shrink-0 accent-focus-ring"
                      />
                      {label}
                    </label>
                    <div className="flex min-w-0 items-center gap-2">
                      <Listbox
                        value={channel.sound}
                        disabled={disabled}
                        onChange={(sound: NotificationSoundId) =>
                          updateChannel(kind, { ...channel, sound })
                        }
                      >
                        <ListboxButton
                          aria-label={t("notifications.soundFor", {
                            ns: "media",
                            category: label,
                          })}
                          className="flex min-h-10 min-w-0 flex-1 items-center justify-between gap-2 rounded-option border border-solid border-border-default bg-surface-base px-3 text-left text-body text-text-primary"
                        >
                          <span className="truncate">
                            {t(`notifications.sounds.${channel.sound}`, {
                              ns: "media",
                            })}
                          </span>
                          <ChevronDown
                            size={16}
                            className="shrink-0"
                            aria-hidden="true"
                          />
                        </ListboxButton>
                        <ListboxOptions
                          anchor="bottom start"
                          modal={false}
                          className="z-30 w-(--button-width) rounded-lg border border-solid border-border-default bg-surface-canvas p-1 shadow-xl"
                        >
                          <ScrollArea className="max-h-52 overflow-y-auto">
                            {NOTIFICATION_SOUNDS.map((sound) => (
                              <ListboxOption
                                key={sound}
                                value={sound}
                                className="group flex cursor-pointer items-center gap-2 rounded-option px-3 py-2 text-body data-focus:bg-surface-active"
                              >
                                <span className="min-w-0 flex-1">
                                  {t(`notifications.sounds.${sound}`, {
                                    ns: "media",
                                  })}
                                </span>
                                <Check
                                  size={16}
                                  className="invisible shrink-0 group-data-selected:visible"
                                  aria-hidden="true"
                                />
                              </ListboxOption>
                            ))}
                          </ScrollArea>
                        </ListboxOptions>
                      </Listbox>
                      <button
                        type="button"
                        aria-label={previewLabel}
                        title={previewLabel}
                        onClick={() =>
                          void playNotificationSound({ preview: true, kind })
                        }
                        className="grid size-10 shrink-0 place-items-center rounded-option border border-solid border-border-default bg-surface-base text-text-primary hover:bg-surface-hover"
                      >
                        <Play size={16} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3 text-body">
                <label htmlFor="notification-volume">
                  {t("notifications.volume", { ns: "media" })}
                </label>
                <output
                  htmlFor="notification-volume"
                  className="text-right text-text-muted tabular-nums"
                >
                  {percent}%
                </output>
              </div>
              <div className="flex items-center gap-3">
                <Volume1
                  size={16}
                  className="shrink-0 text-text-muted"
                  aria-hidden="true"
                />
                <input
                  id="notification-volume"
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={percent}
                  aria-valuetext={`${percent}%`}
                  onChange={(event) =>
                    change({
                      ...value,
                      volume: Number(event.target.value) / 100,
                    })
                  }
                  className="h-6 min-w-0 flex-1 cursor-pointer accent-focus-ring"
                />
                <Volume2
                  size={16}
                  className="shrink-0 text-text-muted"
                  aria-hidden="true"
                />
              </div>
            </div>
          </fieldset>
          {status.endsWith("error") && (
            <div className="flex items-center justify-between gap-3 text-label text-dialog-error">
              <span role="alert">
                {t(`notifications.${status}`, { ns: "media" })}
              </span>
              <button
                type="button"
                onClick={retry}
                className="rounded-option border-0 bg-surface-base px-3 py-2 text-text-primary hover:bg-surface-hover"
              >
                {t("notifications.retry", { ns: "media" })}
              </button>
            </div>
          )}
          <p className="text-caption text-text-muted">
            {t("settingsPreviewHint")}
          </p>
        </section>
      </div>
    </DialogFrame>
  );
}
