import {
  Combobox,
  ComboboxInput,
  ComboboxLabel,
  ComboboxOption,
  ComboboxOptions,
  DialogTitle,
} from "@headlessui/react";
import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import Cropper, { type Area } from "react-easy-crop";
import { useTranslation } from "react-i18next";
import { cropProfilePhoto } from "../../../../../src/profilePhotoCrop";
import { ProfileListField } from "../../../../../src/components/ProfileListField";
import { DialogClose, DialogFrame } from "../../layout/DialogFrame/DialogFrame";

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

function ProfileTagsField({
  field,
  value,
  onChange,
}: {
  field: keyof typeof choices;
  value: string[];
  onChange: (value: string[]) => void;
}) {
  const { t, i18n } = useTranslation("prototype");
  const [query, setQuery] = useState("");
  const label = (item: string) =>
    i18n.exists(`profileValues.${item}`, { ns: "prototype" })
      ? t(`profileValues.${item}`)
      : item;
  const normalized = (item: string) => item.trim().toLocaleLowerCase();
  const available = choices[field].filter(
    (item) =>
      !value.some((selected) => normalized(selected) === normalized(item)) &&
      normalized(label(item)).includes(normalized(query)),
  );
  const custom = query.trim().slice(0, 40);
  const offerCustom =
    custom &&
    !value.some((item) => normalized(item) === normalized(custom)) &&
    !choices[field].some(
      (item) =>
        normalized(item) === normalized(custom) ||
        normalized(label(item)) === normalized(custom),
    );
  return (
    <div className="grid gap-2">
      <Combobox
        multiple
        value={value}
        onChange={(next) => {
          if (next.length <= 10) onChange(next);
          setQuery("");
        }}
        onClose={() => setQuery("")}
      >
        <ComboboxLabel>{t(field)}</ComboboxLabel>
        <div className="flex flex-wrap gap-2">
          {value.map((item) => (
            <span
              key={item}
              className="inline-flex items-center gap-1 rounded-full bg-surface-tab-selected px-3 py-1 text-label"
            >
              {label(item)}
              <button
                type="button"
                className="grid size-6 place-items-center rounded-full border-0 bg-transparent text-inherit hover:bg-dialog-control-hover"
                aria-label={t("removeProfileItem", { item: label(item) })}
                onClick={() =>
                  onChange(value.filter((selected) => selected !== item))
                }
              >
                <X size={14} aria-hidden="true" />
              </button>
            </span>
          ))}
        </div>
        <ComboboxInput
          className={fieldClass}
          value={query}
          maxLength={40}
          disabled={value.length >= 10}
          placeholder={t("addProfileItem")}
          onChange={(event) => setQuery(event.target.value)}
        />
        <ComboboxOptions
          modal={false}
          anchor="bottom start"
          className="z-30 max-h-52 w-(--input-width) overflow-auto rounded-lg border border-solid border-border-default bg-surface-raised p-1 empty:invisible"
        >
          {available.map((item) => (
            <ComboboxOption
              key={item}
              value={item}
              className="cursor-pointer rounded-lg px-3 py-2 data-focus:bg-surface-active"
            >
              {label(item)}
            </ComboboxOption>
          ))}
          {offerCustom && (
            <ComboboxOption
              value={custom}
              className="cursor-pointer rounded-lg px-3 py-2 data-focus:bg-surface-active"
            >
              {t("addCustomItem", { item: custom })}
            </ComboboxOption>
          )}
        </ComboboxOptions>
      </Combobox>
    </div>
  );
}

async function optimizeImage(file: File) {
  if (
    !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    !file.size ||
    file.size > 10_000_000
  ) {
    throw new Error("invalid_image");
  }
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(
      1,
      500 / image.naturalWidth,
      500 / image.naturalHeight,
    );
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("invalid_image");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/webp", 0.85),
    );
    if (!blob || blob.type !== "image/webp") throw new Error("invalid_image");
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function OwnProfileDialog({
  name,
  profile,
  onSave,
  onClose,
  images,
  imageVersion,
  imageError,
  onImagesChanged,
}: {
  name: string;
  profile: OwnProfile;
  onSave: (name: string, profile: OwnProfile) => void;
  onClose: () => void;
  images: string[];
  imageVersion: number;
  imageError: string;
  onImagesChanged: () => Promise<void>;
}) {
  const { t } = useTranslation("prototype");
  const [draftName, setDraftName] = useState(name);
  const [draft, setDraft] = useState(profile);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [cropFile, setCropFile] = useState<File>();
  const [cropUrl, setCropUrl] = useState<string>();
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [cropArea, setCropArea] = useState<Area>();
  const avatarInput = useRef<HTMLInputElement>(null);
  const galleryInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!cropFile) return;
    const url = URL.createObjectURL(cropFile);
    setCropUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [cropFile]);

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

  async function addGallery(file: File) {
    const slot = [1, 2, 3, 4, 5].find(
      (item) => !images.includes(`${item}.webp`),
    );
    if (!slot) return;
    setBusy(true);
    setError("");
    try {
      const blob = await optimizeImage(file);
      await changeImage(`${slot}.webp`, blob);
    } catch (cause) {
      console.error("Could not process image:", cause);
      setError(t("imageInvalid"));
      setBusy(false);
    }
  }

  return (
    <DialogFrame
      open
      onClose={onClose}
      panelClassName="w-dialog-profile text-left"
    >
      <DialogClose />
      <DialogTitle className="pr-10 text-section-title">
        {t("editProfile")}
      </DialogTitle>
      <p className="mt-2! text-label text-text-muted">
        {t("profileLocalNotice")}
      </p>
      <form
        className="mt-5 grid gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          const cleaned = draftName.trim();
          if (!cleaned) return;
          onSave(cleaned, draft);
          onClose();
        }}
      >
        <section className="grid gap-3">
          <h3 className="text-body font-bold">{t("avatar")}</h3>
          <div className="flex items-center gap-3">
            {images.includes("avatar.webp") && (
              <img
                className="size-16 rounded-full object-cover"
                src={`${imageRoute}/avatar.webp?v=${imageVersion}`}
                alt={t("avatar")}
              />
            )}
            <button
              type="button"
              className={buttonClass}
              disabled={busy || !!imageError}
              onClick={() => avatarInput.current?.click()}
            >
              {t("chooseAvatar")}
            </button>
            {images.includes("avatar.webp") && (
              <button
                type="button"
                className={buttonClass}
                disabled={busy}
                onClick={() => void changeImage("avatar.webp")}
              >
                {t("remove")}
              </button>
            )}
          </div>
          <input
            ref={avatarInput}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (!file) return;
              if (
                !["image/jpeg", "image/png", "image/webp"].includes(
                  file.type,
                ) ||
                !file.size ||
                file.size > 10_000_000
              ) {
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
        <label className="grid gap-2">
          {t("displayName")}
          <input
            className={fieldClass}
            value={draftName}
            maxLength={40}
            required
            onChange={(event) => setDraftName(event.target.value)}
          />
        </label>
        <label className="grid gap-2">
          {t("about")}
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
        <label className="grid gap-2">
          {t("country")}
          <input
            className={fieldClass}
            value={draft.country}
            maxLength={40}
            onChange={(event) =>
              setDraft({ ...draft, country: event.target.value })
            }
          />
        </label>
        <div className="[&_.control-field]:w-full [&_.control-field]:rounded-lg [&_.control-field]:border [&_.control-field]:border-solid [&_.control-field]:border-surface-active [&_.control-field]:bg-surface-base [&_.control-field]:px-3 [&_.control-field]:py-2 [&_.control-field]:text-white">
          <ProfileListField
            field="languages"
            value={draft.languages}
            disabled={false}
            onChange={(languages) => setDraft({ ...draft, languages })}
          />
        </div>
        {choiceFields.map((field) => (
          <ProfileTagsField
            key={field}
            field={field}
            value={draft[field]}
            onChange={(value) => setDraft({ ...draft, [field]: value })}
          />
        ))}
        <div className="[&_.control-field]:w-full [&_.control-field]:rounded-lg [&_.control-field]:border [&_.control-field]:border-solid [&_.control-field]:border-surface-active [&_.control-field]:bg-surface-base [&_.control-field]:px-3 [&_.control-field]:py-2 [&_.control-field]:text-white">
          <ProfileListField
            field="interests"
            value={draft.hobbies}
            disabled={false}
            onChange={(hobbies) => setDraft({ ...draft, hobbies })}
          />
        </div>
        <section className="grid gap-3">
          <h3 className="text-body font-bold">
            {t("gallery")} (
            {images.filter((image) => image !== "avatar.webp").length}/5)
          </h3>
          <p className="text-caption text-text-muted">{t("galleryHint")}</p>
          <div className="grid grid-cols-3 gap-3">
            {images
              .filter((image) => image !== "avatar.webp")
              .map((image) => (
                <div key={image} className="grid gap-2">
                  <img
                    className="aspect-square w-full rounded-lg object-cover"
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
          <button
            type="button"
            className={buttonClass}
            disabled={
              busy ||
              !!imageError ||
              images.filter((image) => image !== "avatar.webp").length >= 5
            }
            onClick={() => galleryInput.current?.click()}
          >
            {t("addImage")}
          </button>
          <input
            ref={galleryInput}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) void addGallery(file);
            }}
          />
        </section>
        {(error || imageError) && (
          <p role="alert" className="text-red-400">
            {error || imageError}
          </p>
        )}
        <button
          type="submit"
          className="rounded-lg border-0 bg-dialog-action p-3 text-white hover:brightness-115"
          disabled={busy}
        >
          {t("save")}
        </button>
      </form>
    </DialogFrame>
  );
}
