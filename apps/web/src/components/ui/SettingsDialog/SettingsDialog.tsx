import {
  Listbox,
  ListboxButton,
  ListboxOption,
  ListboxOptions,
} from "@headlessui/react";
import {
  Check,
  ChevronDown,
  Globe2,
  MessageSquare,
  Volume2,
} from "lucide-react";
import { DE, DK, GB } from "country-flag-icons/react/3x2";
import { useTranslation } from "react-i18next";
import { LANGUAGES, setLanguage } from "../../../i18n";
import {
  setTwelveHourClock,
  useTwelveHourClock,
} from "../../../clockPreference";
import type { NotificationSoundPreferences } from "../../../preferences";
import { Modal } from "../Modal/Modal";
import { NotificationSoundSettings } from "../../notifications/NotificationSoundDialog/NotificationSoundDialog";
import { SettingsCheckbox } from "../SettingsCheckbox/SettingsCheckbox";
import { SectionHeading } from "../Typography/Typography";
import { Button } from "../Button/Button";
import { ScrollArea } from "../../../../components/layout/ScrollArea/ScrollArea";
import {
  FORM_SELECT_BUTTON,
  FORM_SELECT_MENU,
  FORM_SELECT_OPTION,
} from "../../../../components/ui/FormControl/styles";
import {
  MESSAGE_RETENTION_OPTIONS,
  type MessageRetention,
} from "../../../../../../shared/messageRetention.mjs";

const FLAGS = { en: GB, da: DK, de: DE };

export function SettingsDialog({
  movements,
  notifications,
  retention,
  onClose,
}: {
  movements: { checked: boolean; onChange: (checked: boolean) => void };
  notifications: {
    value: NotificationSoundPreferences;
    onChange: (value: NotificationSoundPreferences) => void;
    status?: "loading" | "saving" | "saved" | "load-error" | "save-error";
    onRetry: () => void;
  };
  retention: {
    value: MessageRetention;
    onChange: (value: MessageRetention) => void;
    status: "loading" | "saving" | "saved" | "load-error" | "save-error";
    onRetry: () => void;
  };
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const twelveHour = useTwelveHourClock();
  const heading = "flex items-center gap-2 text-neutral-200";
  return (
    <Modal title={t("settings.title")} onClose={onClose} closable size="wide">
      <div className="divide-y divide-neutral-700/70">
        <section className="space-y-4 pb-5" aria-labelledby="settings-general">
          <SectionHeading id="settings-general" className={heading}>
            <Globe2 aria-hidden="true" className="size-4 text-neutral-400" />
            {t("settings.general")}
          </SectionHeading>
          <fieldset className="space-y-2">
            <legend className="mb-2 text-sm text-neutral-400">
              {t("language.label")}
            </legend>
            <div className="@container grid grid-cols-3 gap-2">
              {LANGUAGES.map((language) => {
                const Flag = FLAGS[language.code as keyof typeof FLAGS];
                return (
                  <label
                    key={language.code}
                    className="relative min-w-0 cursor-pointer"
                  >
                    <input
                      type="radio"
                      name="settings-language"
                      value={language.code}
                      checked={i18n.resolvedLanguage === language.code}
                      onChange={() => setLanguage(language.code)}
                      className="peer sr-only"
                    />
                    <span className="flex h-full min-h-11 flex-col items-center justify-center gap-2 rounded border border-neutral-700 px-2 py-2 text-sm peer-not-checked:hover:bg-surface-hover peer-checked:border-indigo-400 peer-checked:bg-indigo-500/10 peer-focus-visible:outline-2 peer-focus-visible:outline-indigo-400 @min-[24rem]:flex-row">
                      {Flag && (
                        <Flag
                          aria-hidden="true"
                          className="h-3 w-5 shrink-0 rounded-sm"
                        />
                      )}
                      {language.label}
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>
          <SettingsCheckbox
            label={t("settings.twelveHourClock")}
            checked={twelveHour}
            onChange={setTwelveHourClock}
          />
        </section>
        <section className="space-y-3 py-5" aria-labelledby="settings-activity">
          <SectionHeading id="settings-activity" className={heading}>
            <MessageSquare
              aria-hidden="true"
              className="size-4 text-neutral-400"
            />
            {t("settings.activity")}
          </SectionHeading>
          <SettingsCheckbox
            label={t("room.showMovements")}
            checked={movements.checked}
            onChange={movements.onChange}
          />
          <div className="space-y-2">
            <span className="block text-sm text-neutral-300">
              {t("settings.messageRetention")}
            </span>
            <Listbox
              value={retention.value}
              onChange={retention.onChange}
              disabled={
                retention.status === "loading" ||
                retention.status === "load-error"
              }
            >
              <ListboxButton
                aria-label={t("settings.messageRetention")}
                className={`${FORM_SELECT_BUTTON} data-disabled:cursor-default data-disabled:opacity-50`}
              >
                <span className="truncate">
                  {t(`settings.retention.${retention.value}`)}
                </span>
                <ChevronDown aria-hidden="true" className="size-4 shrink-0" />
              </ListboxButton>
              <ListboxOptions
                anchor={{ to: "bottom start", gap: 4, padding: 8 }}
                modal={false}
                className={`${FORM_SELECT_MENU} z-70`}
              >
                <ScrollArea className="max-h-52 overflow-y-auto">
                  {MESSAGE_RETENTION_OPTIONS.map((option) => (
                    <ListboxOption
                      key={option}
                      value={option}
                      className={FORM_SELECT_OPTION}
                    >
                      <span className="min-w-0 flex-1">
                        {t(`settings.retention.${option}`)}
                      </span>
                      <Check
                        aria-hidden="true"
                        className="invisible size-4 shrink-0 group-data-selected:visible"
                      />
                    </ListboxOption>
                  ))}
                </ScrollArea>
              </ListboxOptions>
            </Listbox>
            <p className="text-sm text-neutral-400">
              {t("settings.retentionHint")}
            </p>
            {retention.status.endsWith("error") && (
              <div
                role="alert"
                className="flex items-center justify-between gap-3 text-sm text-red-300"
              >
                <span>{t(`settings.retention.${retention.status}`)}</span>
                <Button
                  type="button"
                  onClick={retention.onRetry}
                  variant="secondary"
                >
                  {t("notifications.retry")}
                </Button>
              </div>
            )}
          </div>
        </section>
        <section className="space-y-4 pt-5" aria-labelledby="settings-sounds">
          <SectionHeading id="settings-sounds" className={heading}>
            <Volume2 aria-hidden="true" className="size-4 text-neutral-400" />
            {t("notifications.title")}
          </SectionHeading>
          <NotificationSoundSettings {...notifications} />
        </section>
      </div>
    </Modal>
  );
}
