import { useEffect, useRef, useState } from "react";
import Cropper, { type Area } from "react-easy-crop";
import { Upload, RotateCcw } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cropProfilePhoto } from "../../../profilePhotoCrop";
import { Button } from "../../ui/Button/Button";
import { Modal } from "../../ui/Modal/Modal";
import { ErrorAlert } from "../../ui/ErrorAlert/ErrorAlert";
import { PROFILE_PHOTO_MAX_SOURCE_BYTES } from "../../../../../../shared/profilePhotos.mjs";

// Adapted from incrementish/grids: square pan/zoom crop, reset, Apply and Cancel.
export function ProfilePhotoCrop({
  onApply,
  disabled,
  preview,
  previewSrcSet,
  selected,
  onSelect,
  onError,
  name,
}: {
  onApply: (photo: Blob) => void;
  disabled: boolean;
  preview?: string;
  previewSrcSet?: string;
  selected: boolean;
  onSelect: () => void;
  onError: (code: string | undefined) => void;
  name: string;
}) {
  const { t } = useTranslation();
  const fileInput = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File>();
  const [source, setSource] = useState<string>();
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [area, setArea] = useState<Area>();
  const [error, setError] = useState<string>();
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
  const reportError = (code: string | undefined) => {
    setError(code);
    onError(code);
  };

  return (
    <div className="relative aspect-square">
      {preview && (
        <label className="block aspect-square cursor-pointer rounded-full">
          <input
            type="radio"
            name={name}
            value="uploaded-photo"
            checked={selected}
            disabled={disabled}
            onChange={onSelect}
            aria-label={t("picture.option", { number: 1 })}
            className="peer sr-only"
          />
          <span className="flex aspect-square w-full items-center justify-center rounded-full border border-transparent p-1 peer-checked:border-indigo-400 peer-checked:bg-indigo-500/10 peer-focus-visible:outline-2 peer-focus-visible:outline-indigo-400">
            <span className="aspect-square w-full overflow-hidden rounded-full bg-neutral-800 ring-1 ring-neutral-600">
              <img
                src={preview}
                srcSet={previewSrcSet}
                sizes={
                  previewSrcSet
                    ? "(max-width: 416px) calc(25vw - 20.75px), 83px"
                    : undefined
                }
                alt={t("picture.photoPreview")}
                draggable={false}
                className="h-full w-full object-cover"
              />
            </span>
          </span>
        </label>
      )}
      <button
        type="button"
        aria-label={t("picture.upload")}
        disabled={disabled}
        onClick={() => fileInput.current?.click()}
        className={
          preview
            ? "absolute bottom-1 right-1 flex size-7 items-center justify-center rounded-full bg-neutral-800 text-neutral-200 ring-1 ring-neutral-600 hover:bg-neutral-700 focus-visible:outline-2 focus-visible:outline-indigo-400 disabled:opacity-50"
            : "flex aspect-square w-full items-center justify-center rounded-full border border-transparent p-1 focus-visible:outline-2 focus-visible:outline-indigo-400 disabled:opacity-50"
        }
      >
        {preview ? (
          <Upload aria-hidden="true" className="size-4" />
        ) : (
          <span className="flex aspect-square w-full items-center justify-center rounded-full bg-neutral-800 text-neutral-200 ring-1 ring-neutral-600 hover:bg-neutral-700">
            <Upload aria-hidden="true" className="size-6" />
          </span>
        )}
      </button>
      <input
        ref={fileInput}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        aria-label={t("picture.upload")}
        className="hidden"
        disabled={disabled}
        onChange={(event) => {
          const selected = event.target.files?.[0];
          event.target.value = "";
          if (!selected) return;
          if (selected.size > PROFILE_PHOTO_MAX_SOURCE_BYTES) {
            reportError("profile_photo_too_large");
            return;
          }
          if (
            !["image/jpeg", "image/png", "image/webp"].includes(
              selected.type,
            ) ||
            !selected.size
          ) {
            reportError("invalid_image");
            return;
          }
          reportError(undefined);
          setPosition({ x: 0, y: 0 });
          setZoom(1);
          setArea(undefined);
          setFile(selected);
        }}
      />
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
                mediaProps={{ onError: () => reportError("invalid_image") }}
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
            <ErrorAlert code={error ?? null} />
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
                disabled={!area || Boolean(error)}
                onClick={async () => {
                  if (!area || busy) return;
                  setBusy(true);
                  try {
                    const photo = await cropProfilePhoto(source, area);
                    onApply(photo);
                    setFile(undefined);
                    setSource(undefined);
                  } catch {
                    reportError("invalid_image");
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
