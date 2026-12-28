import {
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  CloseButton,
  Dialog,
  DialogPanel,
  DialogTitle,
} from "@headlessui/react";
import { X } from "lucide-react";
import { useTranslation } from "react-i18next";
import Lightbox, { ImageSlide, isImageSlide } from "yet-another-react-lightbox";
import Inline from "yet-another-react-lightbox/plugins/inline";
import "yet-another-react-lightbox/styles.css";
import { getCountryLabel } from "../../../prototype/src/countries";
import { galleryThumbnailUrl } from "../../../prototype/src/galleryImages";
import {
  findLanguageOption,
  getLanguageOptions,
} from "../../../prototype/src/languages";
import { DialogClose, DialogFrame } from "../../layout/DialogFrame/DialogFrame";
import { ProfileHeader } from "./ProfileHeader";
import { ProfileFacts } from "./ProfileFacts";
import { ProfileAbout, ProfileDetails } from "./ProfileDetails";
import { ProfileInterestList } from "./ProfileInterestList";

type ProfileDetails = {
  about: string;
  country: string;
  languages: string[];
  openTo: string[];
  interestedIn: string[];
  sexualInterests: string[];
  hobbies: string[];
};

const galleryPlugins = [Inline];

function InterestList({ title, items }: { title: string; items: string[] }) {
  const { t, i18n } = useTranslation("prototype");
  const { t: common } = useTranslation();
  return (
    <ProfileInterestList
      title={title}
      items={items}
      empty={common("avatar.other")}
      renderItem={(item) =>
        i18n.exists(`profileValues.${item}`, { ns: "prototype" })
          ? t(`profileValues.${item}`)
          : item
      }
    />
  );
}

export function ProfileDialog({
  open,
  onClose,
  displayName,
  avatarSrc,
  avatar,
  status,
  presence,
  profile,
  age,
  gender,
  genderIcon,
  countryFlag,
  extraFacts,
  gallery,
  onEdit,
  editor,
  saving = false,
  embedded = false,
  headerActions,
  headerBadges,
}: {
  open: boolean;
  onClose: () => void;
  displayName?: string | null;
  avatarSrc?: string;
  avatar?: ReactNode;
  status?: string;
  presence?: "online" | "inactive" | "offline";
  profile?: ProfileDetails;
  age?: number;
  gender?: string;
  genderIcon?: ReactNode;
  countryFlag?: ReactNode;
  extraFacts?: ReactNode;
  gallery?: string[];
  onEdit?: () => void;
  editor?: ReactNode;
  saving?: boolean;
  embedded?: boolean;
  headerActions?: ReactNode;
  headerBadges?: ReactNode;
}) {
  const { t, i18n } = useTranslation("prototype");
  const { t: common } = useTranslation();
  const notSpecified = common("avatar.other");
  const locale = i18n.resolvedLanguage ?? "en";
  const languageOptions = useMemo(() => getLanguageOptions(locale), [locale]);
  const [selectedImage, setSelectedImage] = useState<number | null>(null);
  const [viewedImages, setViewedImages] = useState<Set<string>>(
    () => new Set(),
  );
  const slides = useMemo(
    () =>
      (gallery ?? []).map((image, index) => ({
        src: image,
        thumbnail: galleryThumbnailUrl(image),
        alt: t("galleryImageNumber", { number: index + 1 }),
      })),
    [gallery, t],
  );
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const editButtonRef = useRef<HTMLButtonElement>(null);
  const galleryGridRef = useRef<HTMLDivElement>(null);
  const galleryViewerRef = useRef<HTMLDivElement>(null);
  const galleryKeyboardRef = useRef(false);
  const wasEditing = useRef(false);
  const editing = Boolean(editor);
  useLayoutEffect(() => {
    if (editing && !wasEditing.current)
      closeButtonRef.current?.focus({ preventScroll: true });
    else if (!editing && wasEditing.current)
      editButtonRef.current?.focus({ preventScroll: true });
    wasEditing.current = editing;
  }, [editing]);
  useLayoutEffect(() => {
    if (selectedImage !== null) {
      galleryViewerRef.current
        ?.querySelector('[aria-current="true"]')
        ?.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  }, [selectedImage]);
  const option = (value: string) =>
    i18n.exists(`profileValues.${value}`, { ns: "prototype" })
      ? t(`profileValues.${value}`)
      : value;
  const closeGallery = () => {
    const index = selectedImage;
    if (index !== null && slides[index]) {
      const keyboard = galleryKeyboardRef.current;
      requestAnimationFrame(() => {
        if (galleryViewerRef.current) return;
        if (keyboard)
          galleryGridRef.current?.querySelectorAll("button")[index]?.focus();
        else galleryGridRef.current?.focus({ preventScroll: true });
      });
    }
    setSelectedImage(null);
  };
  const content = (
    <>
      {editor ? (
        <div role="group" aria-label={t("editProfile")}>
          {editor}
        </div>
      ) : (
        <>
          <ProfileHeader
            avatarSrc={avatarSrc}
            avatar={avatar}
            presence={presence}
            status={status}
            badges={headerBadges}
            hasActions={Boolean(headerActions)}
          >
            <DialogTitle className="min-w-0 break-words text-dialog-title">
              {displayName}
            </DialogTitle>
          </ProfileHeader>
          {headerActions && (
            <div className="absolute top-4 right-15 z-10">{headerActions}</div>
          )}
          {profile && (
            <ProfileDetails>
              {(onEdit || (gallery && gallery.length > 0)) && (
                <section>
                  <h3 className="text-caption font-bold text-text-muted">
                    {t("gallery")}
                  </h3>
                  {gallery && gallery.length > 0 ? (
                    <div
                      ref={galleryGridRef}
                      tabIndex={-1}
                      className="mt-2 grid grid-cols-3 gap-2 @[480px]:grid-cols-5"
                    >
                      {gallery.map((image, index) => (
                        <button
                          key={image}
                          type="button"
                          aria-label={t("openGalleryImage", {
                            number: index + 1,
                          })}
                          className="overflow-hidden rounded-lg border-0 bg-surface-base p-0 hover:brightness-115"
                          onClick={(event) => {
                            galleryKeyboardRef.current = event.detail === 0;
                            setViewedImages(new Set([image]));
                            setSelectedImage(index);
                          }}
                        >
                          <img
                            src={galleryThumbnailUrl(image)}
                            alt=""
                            className="aspect-square w-full object-contain"
                          />
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-1.5! text-label text-text-muted">
                      {t("noGalleryImages")}
                    </p>
                  )}
                </section>
              )}
              <ProfileAbout
                title={t("about")}
                separated={Boolean(onEdit || (gallery && gallery.length > 0))}
              >
                {profile.about.trim() ? profile.about : notSpecified}
              </ProfileAbout>
              <ProfileFacts>
                <div>
                  <dt>{t("age")}</dt>
                  <dd>{age ?? notSpecified}</dd>
                </div>
                <div>
                  <dt>{t("gender")}</dt>
                  <dd className="flex items-center gap-inline-compact [&_svg]:shrink-0">
                    {genderIcon}
                    {gender ? option(gender) : notSpecified}
                  </dd>
                </div>
                <div>
                  <dt>{t("country")}</dt>
                  <dd className="flex items-center gap-inline-compact [&_svg]:h-3 [&_svg]:w-5 [&_svg]:shrink-0 [&_svg]:rounded-xs">
                    {countryFlag}
                    {profile.country.trim()
                      ? getCountryLabel(
                          profile.country,
                          i18n.resolvedLanguage ?? "en",
                        )
                      : notSpecified}
                  </dd>
                </div>
                <div>
                  <dt>{t("languages")}</dt>
                  <dd>
                    {profile.languages.length
                      ? profile.languages
                          .map(
                            (language) =>
                              findLanguageOption(languageOptions, language)
                                ?.label ?? option(language),
                          )
                          .join(", ")
                      : notSpecified}
                  </dd>
                </div>
                {extraFacts}
              </ProfileFacts>
              <div className="grid gap-5 border-0 border-t border-solid border-border-divider pt-5 @[480px]:grid-cols-2">
                <InterestList title={t("openTo")} items={profile.openTo} />
                <InterestList title={t("hobbies")} items={profile.hobbies} />
                <InterestList
                  title={t("interestedIn")}
                  items={profile.interestedIn}
                />
                <InterestList
                  title={t("sexualInterests")}
                  items={profile.sexualInterests}
                />
              </div>
              {onEdit && (
                <button
                  ref={editButtonRef}
                  type="button"
                  className="rounded-lg border-0 bg-surface-notification px-4 py-2 text-white hover:brightness-115"
                  onClick={onEdit}
                >
                  {t("editProfile")}
                </button>
              )}
            </ProfileDetails>
          )}
        </>
      )}
      {selectedImage !== null && (
        <Dialog
          open={open}
          onClose={closeGallery}
          className="fixed inset-0 z-30"
        >
          <DialogPanel
            ref={galleryViewerRef}
            className="profile-gallery-viewer flex h-dvh w-full flex-col bg-black/80"
            onPointerDownCapture={() => {
              galleryKeyboardRef.current = false;
            }}
            onKeyDownCapture={() => {
              galleryKeyboardRef.current = true;
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.preventDefault();
                event.stopPropagation();
                closeGallery();
              }
            }}
          >
            <DialogTitle className="sr-only">{t("gallery")}</DialogTitle>
            <div className="relative min-h-0 flex-1">
              <Lightbox
                index={selectedImage}
                slides={slides}
                plugins={galleryPlugins}
                carousel={{ preload: slides.length - 1 }}
                controller={{ closeOnEscape: false }}
                on={{
                  view: ({ index }) => {
                    setViewedImages((current) => {
                      const image = slides[index]?.src;
                      return !image || current.has(image)
                        ? current
                        : new Set([...current, image]);
                    });
                    setSelectedImage(index);
                  },
                }}
                labels={{
                  Previous: t("previousImage"),
                  Next: t("nextImage"),
                  Carousel: t("galleryCarousel"),
                  "Photo gallery": t("gallery"),
                  Slide: t("gallerySlide"),
                  "{index} of {total}": t("galleryImageCount", {
                    index: "{index}",
                    total: "{total}",
                  }),
                }}
                toolbar={{
                  buttons: [
                    <CloseButton
                      key="close"
                      data-autofocus
                      className="yarl__button"
                      aria-label={t("close")}
                    >
                      <X size={28} aria-hidden="true" />
                    </CloseButton>,
                  ],
                }}
                render={{
                  slide: ({ slide, offset, rect }) =>
                    offset !== 0 &&
                    isImageSlide(slide) &&
                    !viewedImages.has(slide.src) ? (
                      <ImageSlide
                        slide={{
                          ...slide,
                          src: galleryThumbnailUrl(slide.src),
                        }}
                        offset={offset}
                        rect={rect}
                        style={{
                          width: "100%",
                          height: "100%",
                          maxWidth: "750px",
                          maxHeight: "750px",
                          objectFit: "contain",
                          zoom: 1,
                        }}
                      />
                    ) : undefined,
                  ...(slides.length === 1
                    ? { buttonPrev: () => null, buttonNext: () => null }
                    : {}),
                }}
              />
            </div>
            {slides.length > 1 && (
              <nav
                aria-label={t("galleryThumbnails")}
                className="profile-gallery-thumbnails flex shrink-0 gap-2 overflow-x-auto p-4"
                onKeyDown={(event) => {
                  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight")
                    return;
                  event.preventDefault();
                  const direction = event.key === "ArrowRight" ? 1 : -1;
                  const buttons =
                    event.currentTarget.querySelectorAll("button");
                  const focusedIndex = Array.from(buttons).findIndex(
                    (button) => button === event.target,
                  );
                  const index =
                    ((focusedIndex < 0 ? selectedImage : focusedIndex) +
                      direction +
                      slides.length) %
                    slides.length;
                  setSelectedImage(index);
                  buttons[index]?.focus({ preventScroll: true });
                }}
              >
                {slides.map((slide, index) => (
                  <button
                    key={slide.src}
                    type="button"
                    aria-label={t("galleryImageCount", {
                      index: index + 1,
                      total: slides.length,
                    })}
                    aria-current={index === selectedImage ? "true" : undefined}
                    className="profile-gallery-thumbnail size-[74px] shrink-0 overflow-hidden rounded border border-solid border-transparent bg-black p-1"
                    onClick={() => setSelectedImage(index)}
                  >
                    <img
                      src={slide.thumbnail}
                      alt=""
                      draggable={false}
                      className="size-full object-cover"
                    />
                  </button>
                ))}
              </nav>
            )}
          </DialogPanel>
        </Dialog>
      )}
    </>
  );
  return embedded ? (
    content
  ) : (
    <DialogFrame
      open={open}
      onClose={onClose}
      panelClassName="person-profile w-dialog-person-profile text-center wrap-anywhere"
    >
      <DialogClose ref={closeButtonRef} autoFocus disabled={saving} />
      {content}
    </DialogFrame>
  );
}
