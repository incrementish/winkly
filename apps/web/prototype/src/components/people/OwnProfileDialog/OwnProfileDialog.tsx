import { DialogTitle } from "@headlessui/react";
import { Camera } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Cropper, { type Area } from "react-easy-crop";
import { ReactCrop, type PercentCrop } from "react-image-crop";
import "react-image-crop/dist/ReactCrop.css";
import { useTranslation } from "react-i18next";
import { cropProfilePhoto } from "../../../../../src/profilePhotoCrop";
import { getProfileListOptions } from "../../../../../src/components/ProfileListField";
import { ProfileHeader } from "../ProfileDialog/ProfileDialog";
import { ProfileMultiSelect } from "./ProfileMultiSelect";

export type OwnProfile = {
  about: string;
  country: string;
  languages: string[];
  openTo: string[];
  interestedIn: string[];
  sexualInterests: string[];
  hobbies: string[];
};

const imageRoute = "/__prototype-images";
const fieldClass =
  "w-full rounded-lg border border-solid border-surface-active bg-surface-base px-3 py-2 text-white";
const buttonClass =
  "rounded-lg border-0 bg-surface-notification px-4 py-2 text-white hover:brightness-115 disabled:opacity-50";
const choices = {
  openTo: [
    "Chat",
    "Friendship",
    "Dating",
    "Relationship",
    "Casual encounters",
    "One-night stand",
  ],
  interestedIn: [
    "Everyone",
    "Men",
    "Women",
    "Non-binary people",
    "Trans people",
  ],
  sexualInterests: [
    "Flirting",
    "Kissing",
    "Cuddling",
    "Sensual touch",
    "Bondage",
    "Roleplay",
  ],
} as const;
const choiceFields = ["openTo", "interestedIn", "sexualInterests"] as const;
const fullImage: PercentCrop = {
  unit: "%",
  x: 0,
  y: 0,
  width: 100,
  height: 100,
};

function validImage(file: File) {
  return (
    ["image/jpeg", "image/png", "image/webp"].includes(file.type) &&
    file.size > 0 &&
    file.size <= 10_000_000
  );
}

async function cropGalleryImage(image: HTMLImageElement, crop: PercentCrop) {
  const x = (image.naturalWidth * crop.x) / 100;
  const y = (image.naturalHeight * crop.y) / 100;
  const width = Math.min(
    (image.naturalWidth * crop.width) / 100,
    image.naturalWidth - x,
  );
  const height = Math.min(
    (image.naturalHeight * crop.height) / 100,
    image.naturalHeight - y,
  );
  if (
    ![x, y, width, height].every(Number.isFinite) ||
    x < 0 ||
    y < 0 ||
    width <= 0 ||
    height <= 0
  )
    throw new Error("invalid_image");
  const scale = Math.min(1, 500 / width, 500 / height);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("invalid_image");
  context.drawImage(
    image,
    x,
    y,
    width,
    height,
    0,
    0,
    canvas.width,
    canvas.height,
  );
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/webp", 0.85),
  );
  if (!blob || blob.type !== "image/webp") throw new Error("invalid_image");
  return blob;
}

export function OwnProfileEditor({
  name,
  profile,
  avatarSrc,
  status,
  presence,
  age,
  gender,
  genderIcon,
  onSave,
  onClose,
  images,
  imageVersion,
  imageError,
  onImagesChanged,
}: {
  name: string;
  profile: OwnProfile;
  avatarSrc?: string;
  status?: string;
  presence?: "online" | "inactive" | "offline";
  age?: number;
  gender?: string;
  genderIcon?: ReactNode;
  onSave: (name: string, profile: OwnProfile) => void;
  onClose: () => void;
  images: string[];
  imageVersion: number;
  imageError: string;
  onImagesChanged: () => Promise<void>;
}) {
  const { t, i18n } = useTranslation("prototype");
  const locale = i18n.resolvedLanguage ?? "en";
  const languageOptions = useMemo(
    () => getProfileListOptions("languages", locale, (key) => t(key)),
    [locale, t],
  );
  const interestOptions = useMemo(
    () => getProfileListOptions("interests", locale, (key) => t(key)),
    [locale, t],
  );
  const [draftName, setDraftName] = useState(name);
  const [draft, setDraft] = useState(profile);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [cropFile, setCropFile] = useState<File>();
  const [cropUrl, setCropUrl] = useState<string>();
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [cropArea, setCropArea] = useState<Area>();
  const [galleryFile, setGalleryFile] = useState<File>();
  const [galleryUrl, setGalleryUrl] = useState<string>();
  const [galleryCrop, setGalleryCrop] = useState<PercentCrop>(fullImage);
  const [galleryLoaded, setGalleryLoaded] = useState(false);
  const avatarInput = useRef<HTMLInputElement>(null);
  const galleryInput = useRef<HTMLInputElement>(null);
  const galleryImage = useRef<HTMLImageElement>(null);
  const galleryImages = images.filter((image) => image !== "avatar.webp");
  useEffect(() => {
    if (!cropFile) return;
    const url = URL.createObjectURL(cropFile);
    setCropUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [cropFile]);
  useEffect(() => {
    if (!galleryFile) return;
    const url = URL.createObjectURL(galleryFile);
    setGalleryUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [galleryFile]);

  async function changeImage(name: string, blob?: Blob) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(
        `${imageRoute}/${name}`,
        blob
          ? {
              method: "PUT",
              headers: { "Content-Type": "image/webp" },
              body: blob,
            }
          : { method: "DELETE" },
      );
      if (response.status === 409) await onImagesChanged();
      if (!response.ok)
        throw new Error(`Image storage returned ${response.status}`);
      await onImagesChanged();
      return true;
    } catch (cause) {
      console.error("Could not save local image:", cause);
      setError(t("imageSaveError"));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function addGallery() {
    if (!galleryImage.current || !galleryLoaded) return;
    const slot = [1, 2, 3, 4, 5].find(
      (item) => !images.includes(`${item}.webp`),
    );
    if (!slot) {
      setError(t("galleryFull"));
      return;
    }
    setBusy(true);
    setError("");
    try {
      const blob = await cropGalleryImage(galleryImage.current, galleryCrop);
      if (await changeImage(`${slot}.webp`, blob)) setGalleryFile(undefined);
    } catch (cause) {
      console.error("Could not process image:", cause);
      setError(t("imageInvalid"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const cleaned = draftName.trim();
        if (!cleaned) return;
        onSave(cleaned, draft);
        onClose();
      }}
    >
      <DialogTitle className="sr-only">{t("editProfile")}</DialogTitle>
      <ProfileHeader
        avatarSrc={avatarSrc}
        status={status}
        presence={presence}
        avatarAction={
          <button
            type="button"
            className="absolute top-0 right-0 grid size-8 place-items-center rounded-full border border-solid border-border-default bg-surface-raised text-white hover:bg-surface-hover disabled:opacity-50"
            aria-label={t("chooseAvatar")}
            disabled={busy || !!imageError}
            onClick={() => avatarInput.current?.click()}
          >
            <Camera size={16} aria-hidden="true" />
          </button>
        }
      >
        <label>
          <span className="sr-only">{t("displayName")}</span>
          <input
            className={fieldClass}
            value={draftName}
            maxLength={40}
            required
            onChange={(event) => setDraftName(event.target.value)}
          />
        </label>
        {images.includes("avatar.webp") && (
          <button
            type="button"
            className="mt-1 border-0 bg-transparent p-0 text-caption text-text-muted hover:text-white disabled:opacity-50"
            disabled={busy}
            onClick={() => void changeImage("avatar.webp")}
          >
            {t("removeAvatar")}
          </button>
        )}
      </ProfileHeader>
      <section className="grid gap-3">
        {!avatarSrc && (
          <button
            type="button"
            className={buttonClass}
            disabled={busy || !!imageError}
            onClick={() => avatarInput.current?.click()}
          >
            {t("chooseAvatar")}
          </button>
        )}
        <input
          ref={avatarInput}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (!file) return;
            if (!validImage(file)) {
              setError(t("imageInvalid"));
              return;
            }
            setError("");
            setPosition({ x: 0, y: 0 });
            setZoom(1);
            setCropArea(undefined);
            setCropFile(file);
          }}
        />
        {cropFile && cropUrl && (
          <div className="grid gap-3">
            <div className="relative h-64 overflow-hidden rounded-lg bg-surface-base">
              <Cropper
                image={cropUrl}
                crop={position}
                zoom={zoom}
                aspect={1}
                maxZoom={8}
                onCropChange={setPosition}
                onZoomChange={setZoom}
                onCropComplete={(_, area) => setCropArea(area)}
                cropperProps={{ "aria-label": t("avatar"), tabIndex: 0 }}
                mediaProps={{ onError: () => setError(t("imageInvalid")) }}
              />
            </div>
            <label className="flex items-center gap-3">
              {t("zoom")}{" "}
              <input
                type="range"
                min="1"
                max="8"
                step="0.01"
                value={zoom}
                onChange={(event) => setZoom(Number(event.target.value))}
              />
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                className={buttonClass}
                disabled={!cropArea || busy}
                onClick={() =>
                  void (async () => {
                    if (!cropArea) return;
                    try {
                      const blob = await cropProfilePhoto(cropUrl, cropArea);
                      if (await changeImage("avatar.webp", blob))
                        setCropFile(undefined);
                    } catch (cause) {
                      console.error("Could not crop avatar:", cause);
                      setError(t("imageInvalid"));
                    }
                  })()
                }
              >
                {t("applyCrop")}
              </button>
              <button
                type="button"
                className={buttonClass}
                onClick={() => setCropFile(undefined)}
              >
                {t("cancel")}
              </button>
            </div>
          </div>
        )}
      </section>
      <div className="profile-details mt-6 grid gap-5 text-left">
        <section className="grid gap-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-caption font-bold text-text-muted">
              {t("gallery")} ({galleryImages.length}/5)
            </h3>
            <button
              type="button"
              className="rounded-lg border-0 bg-surface-notification px-3 py-1 text-label text-white hover:brightness-115 disabled:opacity-50"
              disabled={
                busy ||
                !!imageError ||
                galleryImages.length >= 5 ||
                !!galleryFile
              }
              onClick={() => galleryInput.current?.click()}
            >
              {t("addImage")}
            </button>
          </div>
          {!galleryImages.length && (
            <p className="text-label text-text-muted">{t("noGalleryImages")}</p>
          )}
          {galleryImages.length > 0 && (
            <div className="grid grid-cols-3 gap-3">
              {galleryImages.map((image) => (
                <div key={image} className="grid gap-2">
                  <img
                    className="aspect-square w-full rounded-lg bg-surface-base object-contain"
                    src={`${imageRoute}/${image}?v=${imageVersion}`}
                    alt={t("galleryImage")}
                  />
                  <button
                    type="button"
                    className={buttonClass}
                    disabled={busy}
                    onClick={() => void changeImage(image)}
                  >
                    {t("remove")}
                  </button>
                </div>
              ))}
            </div>
          )}
          <input
            ref={galleryInput}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (!file) return;
              if (!validImage(file)) {
                setError(t("imageInvalid"));
                return;
              }
              setError("");
              setGalleryLoaded(false);
              setGalleryCrop(fullImage);
              setGalleryUrl(undefined);
              setGalleryFile(file);
            }}
          />
          {galleryFile && galleryUrl && (
            <div className="grid gap-3">
              <p className="text-label text-text-muted">
                {t("galleryCropHelp")}
              </p>
              <div className="rounded-lg bg-surface-base p-2 text-center">
                <ReactCrop
                  crop={galleryCrop}
                  onChange={(_, percent) => setGalleryCrop(percent)}
                  disabled={busy}
                  keepSelection
                  ariaLabels={{
                    cropArea: t("cropSelection"),
                    nwDragHandle: t("cropHandle", { edge: t("cropEdges.nw") }),
                    nDragHandle: t("cropHandle", { edge: t("cropEdges.n") }),
                    neDragHandle: t("cropHandle", { edge: t("cropEdges.ne") }),
                    eDragHandle: t("cropHandle", { edge: t("cropEdges.e") }),
                    seDragHandle: t("cropHandle", { edge: t("cropEdges.se") }),
                    sDragHandle: t("cropHandle", { edge: t("cropEdges.s") }),
                    swDragHandle: t("cropHandle", { edge: t("cropEdges.sw") }),
                    wDragHandle: t("cropHandle", { edge: t("cropEdges.w") }),
                  }}
                >
                  <img
                    ref={galleryImage}
                    src={galleryUrl}
                    alt={t("galleryImage")}
                    className="block max-h-80 max-w-full"
                    onLoad={() => setGalleryLoaded(true)}
                    onError={() => {
                      setGalleryLoaded(false);
                      setError(t("imageInvalid"));
                    }}
                  />
                </ReactCrop>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  className={buttonClass}
                  disabled={
                    busy ||
                    !galleryLoaded ||
                    !galleryCrop.width ||
                    !galleryCrop.height
                  }
                  onClick={() => void addGallery()}
                >
                  {t("applyCrop")}
                </button>
                <button
                  type="button"
                  className={buttonClass}
                  disabled={busy}
                  onClick={() => {
                    setGalleryFile(undefined);
                    setError("");
                  }}
                >
                  {t("cancel")}
                </button>
              </div>
            </div>
          )}
        </section>
        <label className="grid gap-2">
          <span className="text-caption font-bold text-text-muted">
            {t("about")}
          </span>
          <textarea
            className={fieldClass}
            value={draft.about}
            maxLength={1000}
            rows={3}
            onChange={(event) =>
              setDraft({ ...draft, about: event.target.value })
            }
          />
        </label>
        <div className="grid grid-cols-2 gap-4">
          {age !== undefined && (
            <div>
              <p className="text-caption font-bold text-text-muted">
                {t("age")}
              </p>
              <p className="mt-1.5! text-body leading-dialog-fact">{age}</p>
            </div>
          )}
          {gender && genderIcon && (
            <div>
              <p className="text-caption font-bold text-text-muted">
                {t("gender")}
              </p>
              <p className="mt-1.5! flex items-center gap-inline-compact text-body leading-dialog-fact">
                {genderIcon}
                {i18n.exists(`profileValues.${gender}`, { ns: "prototype" })
                  ? t(`profileValues.${gender}`)
                  : gender}
              </p>
            </div>
          )}
          <label className="grid content-start gap-2">
            <span className="text-caption font-bold text-text-muted">
              {t("country")}
            </span>
            <input
              className={fieldClass}
              value={draft.country}
              maxLength={40}
              onChange={(event) =>
                setDraft({ ...draft, country: event.target.value })
              }
            />
          </label>
          <ProfileMultiSelect
            label={t("languages")}
            options={languageOptions}
            value={draft.languages}
            onChange={(languages) => setDraft({ ...draft, languages })}
          />
        </div>
        {choiceFields.map((field) => (
          <ProfileMultiSelect
            key={field}
            label={t(field)}
            options={choices[field].map((item) => ({
              value: item,
              label: i18n.exists(`profileValues.${item}`, { ns: "prototype" })
                ? t(`profileValues.${item}`)
                : item,
              search: item,
            }))}
            value={draft[field]}
            onChange={(value) => setDraft({ ...draft, [field]: value })}
            allowCustom
          />
        ))}
        <ProfileMultiSelect
          label={t("hobbies")}
          options={interestOptions}
          value={draft.hobbies}
          onChange={(hobbies) => setDraft({ ...draft, hobbies })}
          allowCustom
        />
        {(error || imageError) && (
          <p role="alert" className="text-red-400">
            {error || imageError}
          </p>
        )}
        <div className="flex gap-2">
          <button
            type="button"
            className={`${buttonClass} flex-1`}
            onClick={onClose}
          >
            {t("cancel")}
          </button>
          <button
            type="submit"
            className="flex-1 rounded-lg border-0 bg-dialog-action p-3 text-white hover:brightness-115"
            disabled={busy || !!galleryFile}
          >
            {t("save")}
          </button>
        </div>
      </div>
    </form>
  );
}
