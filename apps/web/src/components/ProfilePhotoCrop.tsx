import { useEffect, useRef, useState } from "react";
import Cropper, { type Area } from "react-easy-crop";
import { Upload, RotateCcw } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cropProfilePhoto } from "../profilePhotoCrop";
import { Button } from "./Button";
import { Modal } from "./Modal";

// Adapted from incrementish/grids: square pan/zoom crop, reset, Apply and Cancel.
export function ProfilePhotoCrop({
  onApply,
  disabled,
}: {
  onApply: (photo: Blob) => void;
  disabled: boolean;
}) {
  const { t } = useTranslation();
  const fileInput = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File>();
  const [source, setSource] = useState<string>();
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [area, setArea] = useState<Area>();
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setSource(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  const close = () => {
    if (busy) return;
    setFile(undefined);
    setSource(undefined);
  };

  return (
    <div className="space-y-2">
      <Button
        icon={Upload}
        disabled={disabled}
        onClick={() => fileInput.current?.click()}
      >
        {t("picture.upload")}
      </Button>
      <p className="text-xs text-neutral-400">{t("picture.uploadHint")}</p>
      <input
        ref={fileInput}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        aria-label={t("picture.upload")}
        className="sr-only"
        disabled={disabled}
        onChange={(event) => {
          const selected = event.target.files?.[0];
          event.target.value = "";
          if (!selected) return;
          if (
            !["image/jpeg", "image/png", "image/webp"].includes(
              selected.type,
            ) ||
            selected.size > 10_000_000 ||
            !selected.size
          ) {
            setError(true);
            return;
          }
          setError(false);
          setPosition({ x: 0, y: 0 });
          setZoom(1);
          setArea(undefined);
          setFile(selected);
        }}
      />
      {error && !file && (
        <p role="alert" className="text-sm text-red-300">
          {t("errors.invalid_image")}
        </p>
      )}
      {file && source && (
        <Modal title={t("picture.cropTitle")} onClose={close}>
          <div className="space-y-4">
            <div className="relative h-72 overflow-hidden rounded bg-neutral-950">
              <Cropper
                image={source}
                crop={position}
                zoom={zoom}
                aspect={1}
                maxZoom={8}
                onCropChange={setPosition}
                onZoomChange={setZoom}
                onCropComplete={(_percentage, pixels) => setArea(pixels)}
                mediaProps={{ onError: () => setError(true) }}
                cropperProps={{
                  "aria-label": t("picture.cropTitle"),
                  tabIndex: 0,
                }}
              />
            </div>
            <label className="flex items-center gap-3 text-sm">
              {t("picture.zoom")}
              <input
                type="range"
                min={1}
                max={8}
                step={0.01}
                value={zoom}
                disabled={busy}
                onChange={(event) => setZoom(Number(event.target.value))}
                className="min-w-0 flex-1"
              />
            </label>
            {error && (
              <p role="alert" className="text-sm text-red-300">
                {t("errors.invalid_image")}
              </p>
            )}
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                icon={RotateCcw}
                disabled={busy}
                onClick={() => {
                  setPosition({ x: 0, y: 0 });
                  setZoom(1);
                }}
              >
                {t("picture.resetCrop")}
              </Button>
              <Button disabled={busy} onClick={close}>
                {t("nickname.cancel")}
              </Button>
              <Button
                variant="primary"
                loading={busy}
                disabled={!area || error}
                onClick={async () => {
                  if (!area || busy) return;
                  setBusy(true);
                  try {
                    const photo = await cropProfilePhoto(source, area);
                    onApply(photo);
                    setFile(undefined);
                    setSource(undefined);
                  } catch {
                    setError(true);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                {t("picture.applyCrop")}
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
