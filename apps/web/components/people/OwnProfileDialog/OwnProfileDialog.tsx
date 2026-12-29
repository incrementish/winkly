import {
  Combobox,
  ComboboxInput,
  ComboboxOption,
  ComboboxOptions,
  DialogTitle,
  Listbox,
  ListboxButton,
  ListboxOption,
  ListboxOptions,
  Popover,
  PopoverButton,
  PopoverPanel,
} from "@headlessui/react";
import { Avatar as DiceBearAvatar, Style } from "@dicebear/core";
import critters from "@dicebear/styles/critters.json";
import lorelei from "@dicebear/styles/lorelei.json";
import pixelArt from "@dicebear/styles/pixel-art.json";
import thumbs from "@dicebear/styles/thumbs.json";
import {
  Camera,
  Check,
  ChevronDown,
  Plus,
  Shuffle,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import Cropper, { type Area } from "react-easy-crop";
import { ReactCrop, type PercentCrop } from "react-image-crop";
import "react-image-crop/dist/ReactCrop.css";
import { useTranslation } from "react-i18next";
import { cropProfilePhoto } from "../../../src/profilePhotoCrop";
import { randomPictures } from "../../../src/chat/picture";
import { getProfileListOptions } from "../../../src/components/people/ProfileListField/ProfileListField";
import { MAX_AGE, MIN_AGE, readBirthDate } from "../../../src/profile";
import {
  getCountryFlag,
  getCountryOptions,
} from "../../../src/profile/countries";
import { galleryThumbnailUrl } from "../../../src/profile/galleryImages";
import {
  findLanguageOption,
  getLanguageOptions,
} from "../../../src/profile/languages";
import { ScrollArea } from "../../layout/ScrollArea/ScrollArea";
import { memberCategoryIcons } from "../MemberFilters/MemberFilters";
import { ProfileHeader } from "../ProfileDialog/ProfileHeader";
import { ProfileMultiSelect } from "./ProfileMultiSelect";

export type OwnProfile = {
  age?: number;
  birthDate?: string;
  gender: "Woman" | "Man" | "Non-binary" | "Other";
  about: string;
  country: string;
  languages: string[];
  openTo: string[];
  interestedIn: string[];
  sexualInterests: string[];
  hobbies: string[];
};

const imageRoute = "/__prototype-images";
type GallerySnapshot = { name: string; revision: string }[];
type GalleryDraftImage = { id: string; name?: string; src: string };
function galleryDrafts(
  snapshot: GallerySnapshot,
  sources: string[],
): GalleryDraftImage[] {
  return snapshot.map(({ name }, index) => {
    const src = sources[index];
    if (!src) throw new Error("Invalid gallery response");
    return { id: name, name, src };
  });
}
export type ProfileImageAdapter = {
  loadGallery: (signal: AbortSignal) => Promise<{
    snapshot: GallerySnapshot;
    sources: string[];
  }>;
  saveGallery: (
    expected: GallerySnapshot,
    images: { name?: string; src: string }[],
  ) => Promise<{ snapshot: GallerySnapshot; sources: string[] }>;
  changeImage: (name: string, blob?: Blob, avatarId?: string) => Promise<void>;
};

function isGallerySnapshot(value: unknown): value is GallerySnapshot {
  return (
    Array.isArray(value) &&
    value.length <= 5 &&
    value.every(
      (item) =>
        item &&
        typeof item === "object" &&
        typeof item.name === "string" &&
        /^[1-5]\.webp$/.test(item.name) &&
        typeof item.revision === "string" &&
        /^[a-f0-9]{64}$/.test(item.revision),
    )
  );
}

function imageDataUrl(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      typeof reader.result === "string"
        ? resolve(reader.result)
        : reject(new Error("Could not read image"));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

const maxAboutLength = 1000;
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
const avatarStyles = [
  new Style(lorelei),
  new Style(pixelArt),
  new Style(critters),
  new Style(thumbs),
];
const genders = ["Woman", "Man", "Non-binary", "Other"] as const;

function ProfileSelect<T extends string>({
  label,
  value,
  placeholder,
  options,
  onChange,
  invalid,
  describedBy,
}: {
  label: string;
  value: T;
  placeholder?: string;
  options: { value: T; label: string; icon?: LucideIcon }[];
  onChange: (value: T) => void;
  invalid?: boolean;
  describedBy?: string;
}) {
  const selected = options.find((option) => option.value === value);
  const SelectedIcon = selected?.icon;
  return (
    <Listbox value={value} onChange={onChange}>
      <ListboxButton
        aria-label={label}
        aria-invalid={invalid}
        aria-describedby={describedBy}
        className={`${fieldClass} flex min-h-11 min-w-0 items-center justify-between gap-1 text-left`}
      >
        <span className="flex min-w-0 items-center gap-2">
          {SelectedIcon && <SelectedIcon size={16} aria-hidden="true" />}
          <span className="truncate">{selected?.label ?? placeholder}</span>
        </span>
        <ChevronDown size={16} className="shrink-0" aria-hidden="true" />
      </ListboxButton>
      <ListboxOptions
        anchor="bottom start"
        modal={false}
        className="z-30 w-(--button-width) min-w-36 rounded-lg border border-solid border-border-default bg-surface-canvas p-1 shadow-xl [--anchor-gap:4px] [--anchor-padding:8px]"
      >
        <ScrollArea className="scroll-inset max-h-52 overflow-y-auto">
          {options.map((option) => (
            <ListboxOption
              key={option.value}
              value={option.value}
              className="group flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-label data-focus:bg-surface-active"
            >
              {option.icon && <option.icon size={16} aria-hidden="true" />}
              <span className="min-w-0 flex-1">{option.label}</span>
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
  );
}

function CountrySelect({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const locale = i18n.resolvedLanguage ?? "en";
  const options = useMemo(() => getCountryOptions(locale), [locale]);
  const [query, setQuery] = useState("");
  const [keyboardFocus, setKeyboardFocus] = useState(false);
  const search = query.trim().toLocaleLowerCase(locale);
  const matching = options.filter((option) =>
    `${option.label} ${option.value} ${option.code}`
      .toLocaleLowerCase(locale)
      .includes(search),
  );
  const label = t("country");
  const selected = options.find((option) => option.value === value);
  const SelectedFlag = selected && getCountryFlag(selected.code);

  return (
    <div
      className="grid gap-2"
      onPointerDownCapture={() => setKeyboardFocus(false)}
      onKeyDownCapture={(event) => {
        if (
          event.key === "Tab" ||
          ((event.key === "Enter" || event.key === " ") &&
            event.target instanceof HTMLButtonElement)
        )
          setKeyboardFocus(true);
      }}
    >
      <span className="text-caption font-bold text-text-muted">{label}</span>
      <Popover>
        <PopoverButton
          aria-label={label}
          className={`${fieldClass} flex min-h-11 items-center justify-between gap-1 text-left`}
          onClick={() => setQuery("")}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") setQuery("");
          }}
        >
          <span className="flex min-w-0 items-center gap-2">
            {SelectedFlag && (
              <SelectedFlag
                className="h-3 w-5 shrink-0 rounded-xs"
                aria-hidden="true"
              />
            )}
            <span className="truncate">{selected?.label ?? value}</span>
          </span>
          <ChevronDown size={16} className="shrink-0" aria-hidden="true" />
        </PopoverButton>
        <PopoverPanel
          anchor="bottom start"
          focus
          className="z-30 flex max-h-floating-panel-height w-(--button-width) flex-col rounded-lg border border-solid border-border-default bg-surface-canvas shadow-xl [--anchor-gap:4px] [--anchor-padding:8px]"
        >
          {({ close }) => (
            <Combobox
              value={value}
              immediate
              onChange={(country) => {
                if (country === null) return;
                onChange(country);
                close();
              }}
            >
              <div className="shrink-0 p-2">
                <ComboboxInput
                  className={`${fieldClass} profile-option-search`}
                  data-keyboard-focus={keyboardFocus}
                  aria-label={t("searchProfileOptions", { field: label })}
                  placeholder={t("searchProfileOptions", { field: label })}
                  autoComplete="off"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  onKeyDownCapture={(event) => {
                    if (event.key === "Tab") event.stopPropagation();
                    if (event.key === "Escape") {
                      event.preventDefault();
                      event.stopPropagation();
                      close();
                    }
                  }}
                  onKeyDown={(event) => {
                    if (
                      event.key === "Enter" &&
                      !event.currentTarget.getAttribute("aria-activedescendant")
                    )
                      event.preventDefault();
                  }}
                />
              </div>
              <ScrollArea className="scroll-inset min-h-0 max-h-52 overflow-y-auto px-1">
                <ComboboxOptions static modal={false}>
                  {matching.map((option) => {
                    const Flag = getCountryFlag(option.code);
                    return (
                      <ComboboxOption
                        key={option.code}
                        value={option.value}
                        className="group flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-label text-white data-focus:bg-surface-active"
                      >
                        {Flag && (
                          <Flag
                            className="h-3 w-5 shrink-0 rounded-xs"
                            aria-hidden="true"
                          />
                        )}
                        <span className="min-w-0 flex-1">{option.label}</span>
                        <Check
                          size={16}
                          className="invisible shrink-0 group-data-selected:visible"
                          aria-hidden="true"
                        />
                      </ComboboxOption>
                    );
                  })}
                </ComboboxOptions>
                {!matching.length && (
                  <p
                    className="px-3 py-2 text-label text-text-muted"
                    role="status"
                  >
                    {t("members.noOptions")}
                  </p>
                )}
              </ScrollArea>
            </Combobox>
          )}
        </PopoverPanel>
      </Popover>
    </div>
  );
}

function randomAvatars(count: number) {
  return randomPictures(count).map((id, index) => ({
    id,
    src: new DiceBearAvatar(avatarStyles[index % avatarStyles.length], {
      seed: id.split(":")[1],
      size: 500,
    }).toDataUri(),
  }));
}

async function avatarImage(src: string) {
  const image = new Image();
  image.src = src;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = 500;
  canvas.height = 500;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Could not create avatar canvas");
  context.drawImage(image, 0, 0, 500, 500);
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/webp", 0.85),
  );
  if (!blob || blob.type !== "image/webp")
    throw new Error("Could not encode avatar");
  return blob;
}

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
  avatar,
  status,
  presence,
  onSave,
  onClose,
  images,
  imageVersion,
  imageError,
  onImagesChanged,
  onSavingChange,
  imageAdapter,
  photoSrc,
}: {
  name: string;
  profile: OwnProfile;
  avatarSrc?: string;
  avatar?: ReactNode;
  status?: string;
  presence?: "online" | "inactive" | "offline";
  onSave: (name: string, profile: OwnProfile) => void | Promise<void>;
  onClose: () => void;
  images: string[];
  imageVersion: number;
  imageError: string;
  onImagesChanged: () => Promise<void>;
  onSavingChange: (saving: boolean) => void;
  imageAdapter?: ProfileImageAdapter;
  photoSrc?: string;
}) {
  const { t, i18n } = useTranslation();
  const locale = i18n.resolvedLanguage ?? "en";
  const languageOptions = useMemo(() => getLanguageOptions(locale), [locale]);
  const interestOptions = useMemo(
    () => getProfileListOptions("interests", locale, (key) => t(key)),
    [locale, t],
  );
  const [draftName, setDraftName] = useState(name);
  const [draft, setDraft] = useState(() => ({
    ...profile,
    languages: profile.languages.map(
      (language) =>
        findLanguageOption(languageOptions, language)?.value ?? language,
    ),
  }));
  const [birthDateParts, setBirthDateParts] = useState(() => {
    const [year = "", month = "", day = ""] =
      profile.birthDate?.split("-") ?? [];
    return { day, month, year };
  });
  const [birthDateTouched, setBirthDateTouched] = useState(false);
  const [birthDateError, setBirthDateError] = useState(false);
  const birthDateHintId = useId();
  const aboutId = useId();
  const aboutCountId = useId();
  const hasBirthDate = Object.values(birthDateParts).some(Boolean);
  const birthDateText = hasBirthDate
    ? `${birthDateParts.year}-${birthDateParts.month}-${birthDateParts.day ? birthDateParts.day.padStart(2, "0") : ""}`
    : "";
  const birthDate = readBirthDate(birthDateText);
  const displayedAge = hasBirthDate
    ? birthDate.ok
      ? birthDate.age
      : undefined
    : birthDateTouched
      ? undefined
      : profile.age;
  const invalidBirthDate = birthDateError && !birthDate.ok;
  const birthDateDescription =
    invalidBirthDate || displayedAge !== undefined
      ? birthDateHintId
      : undefined;
  const monthFormat = new Intl.DateTimeFormat(locale, {
    month: "long",
    timeZone: "UTC",
  });
  const months = Array.from({ length: 12 }, (_, index) => ({
    value: String(index + 1).padStart(2, "0"),
    label: monthFormat.format(new Date(Date.UTC(2000, index, 1))),
  }));
  function updateBirthDate(parts: typeof birthDateParts) {
    setBirthDateParts(parts);
    setBirthDateTouched(true);
  }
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
  const [galleryOriginal, setGalleryOriginal] = useState<GallerySnapshot>();
  const [galleryImages, setGalleryImages] = useState<GalleryDraftImage[]>([]);
  const [galleryLoadFailed, setGalleryLoadFailed] = useState(false);
  const [galleryInitialVersion] = useState(imageVersion);
  const [avatars, setAvatars] = useState(() =>
    avatarSrc &&
    (images.includes("generated.webp") || !images.includes("avatar.webp"))
      ? [{ id: "current", src: avatarSrc }, ...randomAvatars(6)]
      : randomAvatars(7),
  );
  const [selectedAvatar, setSelectedAvatar] = useState<string | undefined>(
    () =>
      images.includes("generated.webp") || !images.includes("avatar.webp")
        ? "current"
        : undefined,
  );
  const avatarInput = useRef<HTMLInputElement>(null);
  const galleryInput = useRef<HTMLInputElement>(null);
  const galleryImage = useRef<HTMLImageElement>(null);
  const nextGalleryId = useRef(0);
  const aboutInput = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        if (imageAdapter) {
          const { snapshot, sources } = await imageAdapter.loadGallery(
            controller.signal,
          );
          if (controller.signal.aborted) return;
          setGalleryOriginal(snapshot);
          setGalleryImages(galleryDrafts(snapshot, sources));
          return;
        }
        const response = await fetch(`${imageRoute}/gallery`, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok)
          throw new Error(`Gallery storage returned ${response.status}`);
        const snapshot: unknown = await response.json();
        if (!isGallerySnapshot(snapshot))
          throw new Error("Invalid gallery response");
        setGalleryOriginal(snapshot);
        setGalleryImages(
          snapshot.map(({ name }) => ({
            id: name,
            name,
            src: `${imageRoute}/${name}?v=${galleryInitialVersion}`,
          })),
        );
      } catch (cause) {
        if (controller.signal.aborted) return;
        console.error("Could not load gallery:", cause);
        setGalleryLoadFailed(true);
      }
    })();
    return () => controller.abort();
  }, [galleryInitialVersion, imageAdapter]);
  const resizeAbout = useCallback(() => {
    const textarea = aboutInput.current;
    if (!textarea) return;
    textarea.style.height = "auto";
    const border = textarea.offsetHeight - textarea.clientHeight;
    textarea.style.height = `${textarea.scrollHeight + border}px`;
  }, []);
  useLayoutEffect(() => {
    resizeAbout();
  }, [draft.about, resizeAbout]);
  useLayoutEffect(() => {
    const textarea = aboutInput.current;
    if (!textarea) return;
    let width = textarea.clientWidth;
    const observer = new ResizeObserver(() => {
      if (width === textarea.clientWidth) return;
      width = textarea.clientWidth;
      resizeAbout();
    });
    observer.observe(textarea);
    return () => observer.disconnect();
  }, [resizeAbout]);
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

  async function changeImage(name: string, blob?: Blob, avatarId?: string) {
    setBusy(true);
    setError("");
    try {
      if (imageAdapter) {
        await imageAdapter.changeImage(name, blob, avatarId);
        await onImagesChanged();
        return true;
      }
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
    if (galleryImages.length >= 5) {
      setError(t("galleryFull"));
      return;
    }
    setBusy(true);
    setError("");
    try {
      const blob = await cropGalleryImage(galleryImage.current, galleryCrop);
      const src = await imageDataUrl(blob);
      const id = `draft-${nextGalleryId.current++}`;
      setGalleryImages((current) => [...current, { id, src }]);
      setGalleryFile(undefined);
    } catch (cause) {
      console.error("Could not process image:", cause);
      setError(t("imageInvalid"));
    } finally {
      setBusy(false);
    }
  }

  async function preserveCurrentAvatar() {
    const current = avatars.find(
      (avatar) => avatar.id === "current" && avatar.src.startsWith(imageRoute),
    );
    if (!current) return;
    const response = await fetch(current.src);
    if (!response.ok)
      throw new Error(`Could not load current avatar: ${response.status}`);
    const blob = await response.blob();
    const src = await imageDataUrl(blob);
    setAvatars((options) =>
      options.map((option) =>
        option.id === "current" ? { ...option, src } : option,
      ),
    );
  }

  async function selectAvatar(avatar: { id: string; src: string }) {
    setBusy(true);
    setError("");
    try {
      const blob = await avatarImage(avatar.src);
      await preserveCurrentAvatar();
      if (await changeImage("generated.webp", blob, avatar.id))
        setSelectedAvatar(avatar.id);
    } catch (cause) {
      console.error("Could not generate avatar:", cause);
      setError(t("imageSaveError"));
    } finally {
      setBusy(false);
    }
  }

  async function selectPhoto() {
    setBusy(true);
    setError("");
    try {
      await preserveCurrentAvatar();
      if (await changeImage("generated.webp")) setSelectedAvatar(undefined);
    } catch (cause) {
      console.error("Could not select profile photo:", cause);
      setError(t("imageSaveError"));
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
        if (!birthDate.ok) {
          setBirthDateError(true);
          return;
        }
        if (
          (!galleryOriginal && !galleryLoadFailed) ||
          busy ||
          galleryFile ||
          cropFile
        )
          return;
        void (async () => {
          setBusy(true);
          onSavingChange(true);
          setError("");
          try {
            const changed =
              galleryOriginal &&
              (galleryImages.length !== galleryOriginal.length ||
                galleryImages.some(
                  (image, index) => image.name !== galleryOriginal[index]?.name,
                ));
            if (changed && galleryOriginal) {
              if (imageAdapter) {
                const { snapshot, sources } = await imageAdapter.saveGallery(
                  galleryOriginal,
                  galleryImages,
                );
                setGalleryOriginal(snapshot);
                setGalleryImages(galleryDrafts(snapshot, sources));
                await onImagesChanged();
              } else {
                const response = await fetch(`${imageRoute}/gallery`, {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    expected: galleryOriginal,
                    images: galleryImages.map((image) =>
                      image.name ? { name: image.name } : { data: image.src },
                    ),
                  }),
                });
                if (response.status === 409) {
                  await onImagesChanged();
                  setError(t("galleryChanged"));
                  return;
                }
                if (!response.ok)
                  throw new Error(
                    `Gallery storage returned ${response.status}`,
                  );
                const snapshot: unknown = await response.json();
                if (!isGallerySnapshot(snapshot))
                  throw new Error("Invalid gallery response");
                setGalleryOriginal(snapshot);
                setGalleryImages(
                  snapshot.map(({ name }) => ({
                    id: name,
                    name,
                    src: `${imageRoute}/${name}?v=${Date.now()}`,
                  })),
                );
                await onImagesChanged();
              }
            }
            await onSave(cleaned, {
              ...draft,
              ...(birthDateTouched
                ? { birthDate: birthDate.birthDate, age: birthDate.age }
                : {}),
            });
            onClose();
          } catch (cause) {
            console.error("Could not save profile:", cause);
            setError(
              cause instanceof Error && cause.message === "gallery_changed"
                ? t("galleryChanged")
                : cause instanceof Error &&
                    i18n.exists(`errors.${cause.message}`, {
                      ns: "translation",
                    })
                  ? i18n.t(`errors.${cause.message}`, { ns: "translation" })
                  : t("imageSaveError"),
            );
          } finally {
            setBusy(false);
            onSavingChange(false);
          }
        })();
      }}
    >
      <DialogTitle className="sr-only">{t("editProfile")}</DialogTitle>
      <ProfileHeader
        avatarSrc={avatarSrc}
        avatar={avatar}
        status={status}
        presence={presence}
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
      </ProfileHeader>
      <section className="grid gap-3">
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
                cropperProps={{ "aria-label": t("avatar.photo"), tabIndex: 0 }}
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
                      await preserveCurrentAvatar();
                      if (await changeImage("avatar.webp", blob)) {
                        if (
                          images.includes("generated.webp") &&
                          !(await changeImage("generated.webp"))
                        )
                          return;
                        setSelectedAvatar(undefined);
                        setCropFile(undefined);
                      }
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
      <div className="profile-details @container mt-6 grid gap-5 border-0 border-t border-solid border-border-divider pt-5 text-left">
        <fieldset className="m-0 grid min-w-0 gap-3 border-0 p-0">
          <legend className="mb-2 p-0 text-caption font-bold text-text-muted">
            {t("avatarChoices")}
          </legend>
          <div className="grid grid-cols-4 gap-2 @[480px]:grid-cols-8">
            <div className="relative">
              {images.includes("avatar.webp") ? (
                <label className="block cursor-pointer">
                  <input
                    type="radio"
                    name="generated-avatar"
                    className="peer sr-only"
                    checked={selectedAvatar === undefined}
                    disabled={busy || !!imageError || !!cropFile}
                    onChange={() => void selectPhoto()}
                    aria-label={t("selectPhoto")}
                  />
                  <span
                    className={`block rounded-full border-2 border-solid border-transparent p-0.5 peer-checked:border-indigo-400 peer-focus-visible:outline-2 peer-focus-visible:outline-indigo-400 ${imageError || cropFile ? "opacity-50" : ""}`}
                  >
                    <img
                      className="aspect-square w-full rounded-full bg-avatar-placeholder object-cover"
                      src={
                        photoSrc ??
                        `${imageRoute}/avatar.webp?v=${imageVersion}`
                      }
                      alt=""
                    />
                  </span>
                </label>
              ) : (
                <button
                  type="button"
                  className={`grid aspect-square w-full place-items-center rounded-full border-2 border-dashed border-border-default bg-surface-base text-text-muted hover:text-white ${imageError ? "opacity-50" : ""}`}
                  disabled={busy || !!imageError}
                  aria-label={t("chooseAvatar")}
                  onClick={() => avatarInput.current?.click()}
                >
                  <Camera size={24} aria-hidden="true" />
                </button>
              )}
              {images.includes("avatar.webp") && (
                <button
                  type="button"
                  className={`absolute right-0 bottom-0 grid size-8 place-items-center rounded-full border border-solid border-border-default bg-surface-raised text-white hover:bg-surface-hover ${imageError ? "opacity-50" : ""}`}
                  disabled={busy || !!imageError}
                  aria-label={t("chooseAvatar")}
                  onClick={() => avatarInput.current?.click()}
                >
                  <Camera size={16} aria-hidden="true" />
                </button>
              )}
            </div>
            {avatars.map((avatar, index) => (
              <label key={avatar.id} className="cursor-pointer">
                <input
                  type="radio"
                  name="generated-avatar"
                  className="peer sr-only"
                  checked={selectedAvatar === avatar.id}
                  disabled={busy || !!imageError || !!cropFile}
                  onChange={() => void selectAvatar(avatar)}
                  aria-label={t("avatarChoice", { number: index + 1 })}
                />
                <span
                  className={`block rounded-full border-2 border-solid border-transparent p-0.5 peer-checked:border-indigo-400 peer-focus-visible:outline-2 peer-focus-visible:outline-indigo-400 ${imageError || cropFile ? "opacity-50" : ""}`}
                >
                  <img
                    className="aspect-square w-full rounded-full bg-avatar-placeholder object-cover"
                    src={avatar.src}
                    alt=""
                  />
                </span>
              </label>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <button
              type="button"
              className={`inline-flex items-center gap-1 border-0 bg-transparent p-0 text-label text-text-muted underline hover:text-white ${imageError || cropFile ? "opacity-50" : ""}`}
              disabled={busy || !!imageError || !!cropFile}
              onClick={() => {
                const selected = avatars.find(
                  (avatar) => avatar.id === selectedAvatar,
                );
                setAvatars([
                  ...(selected ? [selected] : []),
                  ...randomAvatars(selected ? 6 : 7),
                ]);
              }}
            >
              <Shuffle size={16} aria-hidden="true" />
              {t("shuffleAvatars")}
            </button>
          </div>
        </fieldset>
        <section className="grid gap-2">
          <h3 className="text-caption font-bold text-text-muted">
            {t("gallery")} ({galleryImages.length}/5)
          </h3>
          <div className="grid grid-cols-3 gap-3 @[480px]:grid-cols-5">
            {galleryImages.map((image, index) => (
              <div key={image.id} className="group/gallery relative">
                <img
                  className="aspect-square w-full rounded-lg bg-surface-base object-contain"
                  src={image.name ? galleryThumbnailUrl(image.src) : image.src}
                  loading="lazy"
                  decoding="async"
                  alt={t("galleryImage")}
                />
                <button
                  type="button"
                  className="pointer-events-none absolute top-1 right-1 grid size-8 place-items-center rounded-full border-0 bg-surface-selected p-0 text-white opacity-0 shadow-sidebar-action hover:bg-surface-dismiss-hover group-hover/gallery:pointer-events-auto group-hover/gallery:opacity-100 group-has-[:focus-visible]/gallery:pointer-events-auto group-has-[:focus-visible]/gallery:opacity-100 pointer-coarse:pointer-events-auto pointer-coarse:opacity-100 disabled:opacity-50"
                  aria-label={t("removeGalleryImage", { number: index + 1 })}
                  title={t("removeGalleryImage", { number: index + 1 })}
                  disabled={busy || !galleryOriginal}
                  onClick={() =>
                    setGalleryImages((current) =>
                      current.filter((_, position) => position !== index),
                    )
                  }
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </div>
            ))}
            {galleryImages.length < 5 && (
              <button
                type="button"
                className="flex aspect-square w-full flex-col items-center justify-center gap-2 self-start rounded-lg border border-dashed border-border-dropzone bg-surface-dropzone p-2 text-center text-text-primary hover:border-accent hover:bg-surface-dropzone-hover disabled:opacity-50"
                disabled={
                  busy || !!imageError || !galleryOriginal || !!galleryFile
                }
                onClick={() => galleryInput.current?.click()}
              >
                <Plus size={24} aria-hidden="true" />
                <span className="text-label">{t("addImage")}</span>
              </button>
            )}
          </div>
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
        <div className="grid gap-2 border-0 border-t border-solid border-border-divider pt-5">
          <label
            htmlFor={aboutId}
            className="text-caption font-bold text-text-muted"
          >
            {t("about.label")}
          </label>
          <textarea
            ref={aboutInput}
            id={aboutId}
            aria-describedby={aboutCountId}
            className={`${fieldClass} min-h-16 max-h-48 resize-none overflow-y-auto focus:outline-none`}
            value={draft.about}
            maxLength={maxAboutLength}
            rows={3}
            onChange={(event) =>
              setDraft({ ...draft, about: event.target.value })
            }
          />
          <p
            id={aboutCountId}
            className="text-right text-caption text-text-muted"
          >
            {t("characterCount", {
              count: draft.about.length,
              max: maxAboutLength,
            })}
          </p>
        </div>
        <fieldset className="m-0 grid min-w-0 gap-2 border-0 p-0">
          <legend className="mb-2 p-0 text-caption font-bold text-text-muted">
            {t("birthDate")}
          </legend>
          <div className="grid grid-cols-[3.5rem_minmax(0,1fr)_5rem_auto] items-center gap-2">
            <input
              className={`${fieldClass} min-h-11 min-w-0`}
              aria-label={t("birthDay")}
              aria-invalid={invalidBirthDate}
              aria-describedby={birthDateDescription}
              inputMode="numeric"
              autoComplete="bday-day"
              placeholder={t("birthDay")}
              maxLength={2}
              value={birthDateParts.day}
              onChange={(event) =>
                updateBirthDate({
                  ...birthDateParts,
                  day: event.target.value.replace(/\D/g, "").slice(0, 2),
                })
              }
            />
            <ProfileSelect
              label={t("birthMonth")}
              value={birthDateParts.month}
              placeholder={t("birthMonth")}
              options={months}
              invalid={invalidBirthDate}
              describedBy={birthDateDescription}
              onChange={(month) =>
                updateBirthDate({ ...birthDateParts, month })
              }
            />
            <input
              className={`${fieldClass} min-h-11 min-w-0`}
              aria-label={t("birthYear")}
              aria-invalid={invalidBirthDate}
              aria-describedby={birthDateDescription}
              inputMode="numeric"
              autoComplete="bday-year"
              placeholder={t("birthYear")}
              maxLength={4}
              value={birthDateParts.year}
              onChange={(event) =>
                updateBirthDate({
                  ...birthDateParts,
                  year: event.target.value.replace(/\D/g, "").slice(0, 4),
                })
              }
            />
            <button
              type="button"
              className="grid size-11 place-items-center rounded-lg border-0 bg-surface-tab text-white hover:bg-surface-hover disabled:opacity-50"
              aria-label={t("clearBirthDate")}
              title={t("clearBirthDate")}
              disabled={!hasBirthDate && displayedAge === undefined}
              onClick={() => updateBirthDate({ day: "", month: "", year: "" })}
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>
          {invalidBirthDate ? (
            <p
              id={birthDateHintId}
              role="alert"
              className="text-label text-red-400"
            >
              {t("birthDateInvalid", { min: MIN_AGE, max: MAX_AGE })}
            </p>
          ) : (
            displayedAge !== undefined && (
              <p id={birthDateHintId} className="text-label text-text-muted">
                {t("profileYears", { count: displayedAge })}
              </p>
            )
          )}
        </fieldset>
        <div className="grid gap-5 @[480px]:grid-cols-2">
          <div className="grid content-start gap-2">
            <span className="text-caption font-bold text-text-muted">
              {t("gender")}
            </span>
            <ProfileSelect
              label={t("gender")}
              value={draft.gender}
              options={genders.map((gender) => ({
                value: gender,
                label: t(`profileValues.${gender}`),
                icon: memberCategoryIcons[gender],
              }))}
              onChange={(gender) => setDraft({ ...draft, gender })}
            />
          </div>
          <CountrySelect
            value={draft.country}
            onChange={(country) => setDraft({ ...draft, country })}
          />
          <div className="@[480px]:col-span-2">
            <ProfileMultiSelect
              label={t("languages")}
              options={languageOptions}
              value={draft.languages}
              onChange={(languages) => setDraft({ ...draft, languages })}
            />
          </div>
        </div>
        <div className="grid gap-5 border-0 border-t border-solid border-border-divider pt-5 @[480px]:grid-cols-2">
          {choiceFields.map((field) => (
            <ProfileMultiSelect
              key={field}
              label={t(field)}
              options={choices[field].map((item) => ({
                value: item,
                label: i18n.exists(`profileValues.${item}`)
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
        </div>
        {(error || imageError || galleryLoadFailed) && (
          <p role="alert" className="text-red-400">
            {error || imageError || t("imageLoadError")}
          </p>
        )}
        <div className="flex gap-2">
          <button
            type="button"
            className={`${buttonClass} flex-1`}
            onClick={onClose}
            disabled={busy}
          >
            {t("cancel")}
          </button>
          <button
            type="submit"
            className="flex-1 rounded-lg border-0 bg-dialog-action p-3 text-white hover:brightness-115"
            disabled={
              busy ||
              (!galleryOriginal && !galleryLoadFailed) ||
              !!galleryFile ||
              !!cropFile
            }
          >
            {t("save")}
          </button>
        </div>
      </div>
    </form>
  );
}
