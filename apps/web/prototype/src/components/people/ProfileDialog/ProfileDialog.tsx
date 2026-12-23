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
import Thumbnails from "yet-another-react-lightbox/plugins/thumbnails";
import "yet-another-react-lightbox/styles.css";
import "yet-another-react-lightbox/plugins/thumbnails.css";
import { getCountryLabel } from "../../../countries";
import { galleryThumbnailUrl } from "../../../galleryImages";
import { findLanguageOption, getLanguageOptions } from "../../../languages";
import { DialogClose, DialogFrame } from "../../layout/DialogFrame/DialogFrame";
import { PresenceDot } from "../Avatar/Avatar";

type ProfileDetails = {
  about: string;
  country: string;
  languages: string[];
  openTo: string[];
  interestedIn: string[];
  sexualInterests: string[];
  hobbies: string[];
};

const profileFactClasses =
  "m-0 grid grid-cols-2 gap-4 [&_dt]:text-caption [&_dt]:font-bold [&_dt]:text-text-muted [&_dd]:m-0 [&_dd]:mt-1.5 [&_dd]:text-body [&_dd]:leading-dialog-fact";

const galleryPlugins = [Inline, Thumbnails];
const singleImagePlugins = [Inline];

export function ProfileHeader({
  avatarSrc,
  presence,
  status,
  children,
}: {
  avatarSrc?: string;
  presence?: "online" | "inactive" | "offline";
  status?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-center gap-4 pr-11 text-left">
      {avatarSrc && (
        <span className="profile-avatar relative block size-avatar-large shrink-0 [&_.status-dot]:border-surface-raised">
          <img
            className="size-avatar-large rounded-full bg-avatar-placeholder object-cover"
            src={avatarSrc}
            alt=""
          />
          {presence && <PresenceDot presence={presence} />}
        </span>
      )}
      <div className="min-w-0 flex-1">
        {children}
        {status && (
          <p className="mt-1.5! text-label text-text-muted">{status}</p>
        )}
      </div>
    </div>
  );
}

function InterestList({ title, items }: { title: string; items: string[] }) {
  const { t, i18n } = useTranslation("prototype");
  return (
    <section>
      <h3 className="text-caption font-bold text-text-muted">{title}</h3>
      <ul className="mt-2 flex list-none flex-wrap gap-1.5 p-0">
        {items.map((item) => (
          <li
            key={item}
            className="rounded-full bg-surface-tab-selected px-2.5 py-1.5 text-label text-text-tab-selected"
          >
            {i18n.exists(`profileValues.${item}`, { ns: "prototype" })
              ? t(`profileValues.${item}`)
              : item}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function ProfileDialog({
  open,
  onClose,
  displayName,
  avatarSrc,
  status,
  presence,
  profile,
  age,
  gender,
  genderIcon,
  countryFlag,
  gallery,
  onEdit,
  editor,
  saving = false,
}: {
  open: boolean;
  onClose: () => void;
  displayName?: string | null;
  avatarSrc?: string;
  status?: string;
  presence?: "online" | "inactive" | "offline";
  profile?: ProfileDetails;
  age?: number;
  gender?: string;
  genderIcon?: ReactNode;
  countryFlag?: ReactNode;
  gallery?: string[];
  onEdit?: () => void;
  editor?: ReactNode;
  saving?: boolean;
}) {
  const { t, i18n } = useTranslation("prototype");
  const locale = i18n.resolvedLanguage ?? "en";
  const languageOptions = useMemo(() => getLanguageOptions(locale), [locale]);
  const [selectedImage, setSelectedImage] = useState<number | null>(null);
  const slides = useMemo(
    () =>
      (gallery ?? []).map((image, index) => ({
        src: image,
        thumbnail: galleryThumbnailUrl(image),
        alt: t("galleryImageNumber", { number: index + 1 }),
      })),
    [gallery, t],
  );
  const editorRef = useRef<HTMLDivElement>(null);
  const editButtonRef = useRef<HTMLButtonElement>(null);
  const galleryViewerRef = useRef<HTMLDivElement>(null);
  const wasEditing = useRef(false);
  const editing = Boolean(editor);
  useLayoutEffect(() => {
    if (editing && !wasEditing.current)
      editorRef.current?.focus({ preventScroll: true });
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
  return (
    <DialogFrame
      open={open}
      onClose={onClose}
      panelClassName="person-profile w-dialog-profile text-center wrap-anywhere"
    >
      <DialogClose disabled={saving} />
      {editor ? (
        <div
          ref={editorRef}
          tabIndex={-1}
          role="group"
          aria-label={t("editProfile")}
        >
          {editor}
        </div>
      ) : (
        <>
          <ProfileHeader
            avatarSrc={avatarSrc}
            presence={presence}
            status={status}
          >
            <DialogTitle className="text-dialog-title">
              {displayName}
            </DialogTitle>
          </ProfileHeader>
          {profile && (
            <div className="profile-details mt-6 grid gap-5 text-left">
              {(onEdit || (gallery && gallery.length > 0)) && (
                <section>
                  <h3 className="text-caption font-bold text-text-muted">
                    {t("gallery")}
                  </h3>
                  {gallery && gallery.length > 0 ? (
                    <div className="mt-2 grid grid-cols-3 gap-2">
                      {gallery.map((image, index) => (
                        <button
                          key={image}
                          type="button"
                          aria-label={t("openGalleryImage", {
                            number: index + 1,
                          })}
                          className="overflow-hidden rounded-lg border-0 bg-surface-base p-0 hover:brightness-115"
                          onClick={() => setSelectedImage(index)}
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
              <section>
                <h3 className="text-caption font-bold text-text-muted">
                  {t("about")}
                </h3>
                <p className="mt-1.5! text-body leading-normal text-text-primary">
                  {profile.about}
                </p>
              </section>
              <dl className={profileFactClasses}>
                {age !== undefined && (
                  <div>
                    <dt>{t("age")}</dt>
                    <dd>{age}</dd>
                  </div>
                )}
                {gender && genderIcon && (
                  <div>
                    <dt>{t("gender")}</dt>
                    <dd className="flex items-center gap-inline-compact [&_svg]:shrink-0">
                      {genderIcon}
                      {option(gender)}
                    </dd>
                  </div>
                )}
                <div>
                  <dt>{t("country")}</dt>
                  <dd className="flex items-center gap-inline-compact [&_svg]:h-3 [&_svg]:w-5 [&_svg]:shrink-0 [&_svg]:rounded-xs">
                    {countryFlag}
                    {getCountryLabel(
                      profile.country,
                      i18n.resolvedLanguage ?? "en",
                    )}
                  </dd>
                </div>
                <div>
                  <dt>{t("languages")}</dt>
                  <dd>
                    {profile.languages
                      .map(
                        (language) =>
                          findLanguageOption(languageOptions, language)
                            ?.label ?? option(language),
                      )
                      .join(", ")}
                  </dd>
                </div>
              </dl>
              <InterestList title={t("openTo")} items={profile.openTo} />
              <InterestList
                title={t("interestedIn")}
                items={profile.interestedIn}
              />
              <InterestList
                title={t("sexualInterests")}
                items={profile.sexualInterests}
              />
              <InterestList title={t("hobbies")} items={profile.hobbies} />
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
            </div>
          )}
        </>
      )}
      {selectedImage !== null && (
        <Dialog
          open={open}
          onClose={() => setSelectedImage(null)}
          className="fixed inset-0 z-30"
        >
          <DialogPanel
            ref={galleryViewerRef}
            className="profile-gallery-viewer h-dvh w-full bg-black"
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.preventDefault();
                event.stopPropagation();
                setSelectedImage(null);
              }
            }}
          >
            <DialogTitle className="sr-only">{t("gallery")}</DialogTitle>
            <Lightbox
              index={selectedImage}
              slides={slides}
              plugins={slides.length > 1 ? galleryPlugins : singleImagePlugins}
              carousel={{ finite: true, preload: slides.length - 1 }}
              controller={{ closeOnEscape: false }}
              on={{ view: ({ index }) => setSelectedImage(index) }}
              labels={{
                Previous: t("previousImage"),
                Next: t("nextImage"),
                Carousel: t("galleryCarousel"),
                "Photo gallery": t("gallery"),
                Slide: t("gallerySlide"),
                Thumbnails: t("galleryThumbnails"),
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
                  offset !== 0 && isImageSlide(slide) && slide.thumbnail ? (
                    <ImageSlide
                      slide={{ ...slide, src: slide.thumbnail }}
                      offset={offset}
                      rect={rect}
                      style={{
                        width: "100%",
                        height: "100%",
                        maxWidth: "100%",
                        maxHeight: "100%",
                        objectFit: "contain",
                        zoom: 1,
                      }}
                    />
                  ) : undefined,
                ...(slides.length === 1
                  ? { buttonPrev: () => null, buttonNext: () => null }
                  : {}),
              }}
              thumbnails={{
                width: 64,
                height: 64,
                gap: 8,
                imageFit: "cover",
                vignette: false,
              }}
            />
          </DialogPanel>
        </Dialog>
      )}
    </DialogFrame>
  );
}
