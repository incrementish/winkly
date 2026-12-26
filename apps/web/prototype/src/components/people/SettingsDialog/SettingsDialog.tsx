import { DialogTitle } from "@headlessui/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { LANGUAGES, setLanguage } from "../../../i18n";
import { DialogClose, DialogFrame } from "../../layout/DialogFrame/DialogFrame";

export function SettingsDialog({
  onClose,
  signedIn,
}: {
  onClose: () => void;
  signedIn: boolean;
}) {
  const { t, i18n } = useTranslation("prototype");
  const [movements, setMovements] = useState(true);
  const [sounds, setSounds] = useState(true);
  return (
    <DialogFrame
      open
      onClose={onClose}
      panelClassName="w-dialog-profile text-left"
    >
      <DialogClose />
      <DialogTitle className="pr-10 text-section-title">
        {t("settings")}
      </DialogTitle>
      <div className="mt-5 grid gap-5">
        <fieldset className="grid gap-3 border-0 p-0">
          <legend className="mb-3 text-body font-bold">{t("language")}</legend>
          {LANGUAGES.map(({ code, labelKey }) => (
            <label key={code} className="flex items-center gap-3">
              <input
                type="radio"
                className="size-4 accent-focus-ring"
                name="settings-language"
                checked={i18n.resolvedLanguage === code}
                onChange={() => setLanguage(code)}
              />
              {t(labelKey)}
            </label>
          ))}
        </fieldset>
        {signedIn && (
          <section className="grid gap-3 border-0 border-t border-solid border-border-default pt-4">
            <h3 className="text-body font-bold">{t("settingsPreview")}</h3>
            <p className="text-caption text-text-muted">
              {t("settingsPreviewHint")}
            </p>
            <label className="flex items-center gap-3">
              <input
                type="checkbox"
                className="size-4 accent-focus-ring"
                checked={movements}
                onChange={(event) => setMovements(event.target.checked)}
              />
              {t("showMovements")}
            </label>
            <label className="flex items-center gap-3">
              <input
                type="checkbox"
                className="size-4 accent-focus-ring"
                checked={sounds}
                onChange={(event) => setSounds(event.target.checked)}
              />
              {t("notificationSounds")}
            </label>
          </section>
        )}
      </div>
    </DialogFrame>
  );
}
