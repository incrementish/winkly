import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { MemberProfile } from "../../../../../../shared/memberProtocol.mjs";
import {
  OwnProfileEditor,
  type OwnProfile,
  type ProfileImageAdapter,
} from "../../../../components/people/OwnProfileDialog/OwnProfileDialog";
import { ProfileDialog as PrototypeProfileDialog } from "../../../../components/people/ProfileDialog/ProfileDialog";
import { memberCategoryIcons } from "../../../../components/people/MemberFilters/MemberFilters";
import {
  getCountryCode,
  getCountryFlag,
} from "../../../../prototype/src/countries";
import type { Account } from "../../../account";
import { uploadProfilePhoto } from "../../../api";
import { usePictureUri } from "../../../chat/pictureImage";
import type { ActionResult } from "../../../chat/types";
import { normalizeNickname } from "../../../nickname";
import type { ProfileChanges } from "../../../profile";
import { useReloadUiContext } from "../../../reloadUi";
import { useMemberFeatures } from "../MemberFeatures/memberFeaturesContext";
import { Modal } from "../../ui/Modal/Modal";
import { AvatarIcon } from "../Avatar/Avatar";
import type { ProfileSubject } from "../ProfileDialog/ProfileDialog";

type Features = NonNullable<ReturnType<typeof useMemberFeatures>>;

export const genderFor = (
  avatar: ProfileSubject["avatar"],
): OwnProfile["gender"] =>
  avatar === "female"
    ? "Woman"
    : avatar === "male"
      ? "Man"
      : avatar === "trans"
        ? "Non-binary"
        : "Other";
const avatarFor = (gender: OwnProfile["gender"]) =>
  gender === "Woman"
    ? "female"
    : gender === "Man"
      ? "male"
      : gender === "Non-binary"
        ? "trans"
        : "other";

export function LiveOwnProfile({
  open,
  onClose,
  profile,
  account,
  staffToken,
  onSave,
  features,
}: {
  open: boolean;
  onClose: () => void;
  profile: ProfileSubject;
  account: Account | null;
  staffToken?: string;
  onSave: (changes: ProfileChanges) => Promise<ActionResult>;
  features: Features;
}) {
  const { t } = useTranslation();
  const { request } = features;
  const ui = useReloadUiContext();
  const [localEditing, setLocalEditing] = useState(false);
  const editing = ui ? ui.dialog === "profile-edit" : localEditing;
  const setEditing = (value: boolean) => {
    if (ui) ui.setDialog(value ? "profile-edit" : "profile");
    else setLocalEditing(value);
  };
  const [data, setData] = useState<MemberProfile>();
  const [gallery, setGallery] = useState<string[]>([]);
  const [loadingError, setLoadingError] = useState("");
  const [saving, setSaving] = useState(false);
  const [preview, setPreview] = useState<string>();
  const [photoPreview, setPhotoPreview] = useState<string>();
  const pictureUri = usePictureUri(profile.picture);
  const pictureUriRef = useRef(pictureUri);
  pictureUriRef.current = pictureUri;
  const photoPreviewRef = useRef(photoPreview);
  photoPreviewRef.current = photoPreview;
  const previewUrls = useRef<string[]>([]);
  const selected = useRef<{ picture?: string; photo?: Blob }>({});
  const savedPhoto = useRef<{ picture?: string; photo?: Blob }>({});
  const profileRef = useRef(profile);
  profileRef.current = profile;
  const saveRef = useRef(onSave);
  saveRef.current = onSave;

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setLoadingError("");
    void Promise.all([
      request({ action: "profile", target: "self" }, controller.signal),
      request({ action: "gallery", target: "self" }, controller.signal),
    ])
      .then(([person, images]) => {
        if (person.kind !== "profile" || images.kind !== "gallery")
          throw new Error("unavailable");
        if (!controller.signal.aborted) {
          setData(person.profile);
          setGallery(images.images);
        }
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted)
          setLoadingError(
            error instanceof Error ? error.message : "unavailable",
          );
      });
    return () => controller.abort();
  }, [open, request]);

  const adapter = useMemo<ProfileImageAdapter>(() => {
    let revision: string | null = null;
    let sources: string[] = [];
    const snapshot = () =>
      sources.map((_, index) => ({
        name: `${index + 1}.webp`,
        revision: revision ?? "",
      }));
    return {
      async loadGallery(signal) {
        const reply = await request(
          { action: "gallery", target: "self" },
          signal,
        );
        if (reply.kind !== "gallery") throw new Error("unavailable");
        revision = reply.revision;
        sources = reply.images;
        return { snapshot: snapshot(), sources };
      },
      async saveGallery(_expected, images) {
        const next = images.map((image) => {
          const src = image.name
            ? sources[Number(image.name[0]) - 1]
            : image.src;
          if (!src) throw new Error("unavailable");
          return src;
        });
        const reply = await request({
          action: "save-gallery",
          revision,
          images: next,
        });
        if (reply.kind !== "gallery") throw new Error("unavailable");
        revision = reply.revision;
        sources = reply.images;
        setGallery(sources);
        return { snapshot: snapshot(), sources };
      },
      async changeImage(name, blob, avatarId) {
        if (name === "avatar.webp" && blob) {
          savedPhoto.current = { photo: blob };
          selected.current = savedPhoto.current;
          const url = URL.createObjectURL(blob);
          previewUrls.current.push(url);
          photoPreviewRef.current = url;
          setPhotoPreview(url);
          setPreview(url);
        } else if (name === "generated.webp" && blob && avatarId) {
          if (avatarId === "current") {
            selected.current = {};
            setPreview(undefined);
          } else {
            selected.current = { picture: avatarId };
            const url = URL.createObjectURL(blob);
            previewUrls.current.push(url);
            setPreview(url);
          }
        } else if (name === "generated.webp" && !blob) {
          selected.current = savedPhoto.current;
          setPreview(photoPreviewRef.current ?? pictureUriRef.current);
        }
      },
    };
  }, [request]);
  useEffect(
    () => () => {
      for (const url of previewUrls.current) URL.revokeObjectURL(url);
    },
    [],
  );

  useEffect(() => {
    savedPhoto.current = profile.picture?.startsWith("photo:")
      ? { picture: profile.picture }
      : {};
    selected.current = {};
  }, [profile.picture]);

  const ownProfile: OwnProfile | undefined = data && {
    age: profile.age,
    birthDate: profile.birthDate,
    gender: genderFor(profile.avatar),
    about: data.bio,
    country: data.country ?? "",
    languages: data.languages,
    openTo: data.openTo ?? [],
    interestedIn: data.interestedIn ?? [],
    sexualInterests: data.sexualInterests ?? [],
    hobbies: data.interests,
  };
  const finishEditor = () => {
    selected.current = {};
    setPreview(undefined);
    setPhotoPreview(undefined);
    photoPreviewRef.current = undefined;
    for (const url of previewUrls.current) URL.revokeObjectURL(url);
    previewUrls.current = [];
    savedPhoto.current = profile.picture?.startsWith("photo:")
      ? { picture: profile.picture }
      : {};
    setEditing(false);
  };
  const close = () => {
    if (saving) return;
    if (editing) finishEditor();
    else onClose();
  };
  if (!data || !ownProfile)
    return (
      <Modal open={open} onClose={onClose} title={t("profile.title")} closable>
        {loadingError ? t("errors.unavailable") : t("members.loading")}
      </Modal>
    );

  const GenderIcon = memberCategoryIcons[ownProfile.gender];
  const countryCode = getCountryCode(ownProfile.country);
  const CountryFlag = countryCode ? getCountryFlag(countryCode) : undefined;
  const status =
    profile.role === "moderator"
      ? t(profile.admin ? "profile.adminRole" : "room.moderatorBadge")
      : t("identity.member");
  return (
    <PrototypeProfileDialog
      open={open}
      onClose={close}
      displayName={profile.nickname}
      status={status}
      avatarSrc={preview ?? pictureUri}
      avatar={
        !preview && !pictureUri ? (
          <AvatarIcon
            avatar={profile.avatar ?? "other"}
            moderator={profile.role === "moderator"}
            large
          />
        ) : undefined
      }
      profile={ownProfile}
      age={profile.age}
      gender={ownProfile.gender}
      genderIcon={<GenderIcon size={16} aria-hidden="true" />}
      countryFlag={CountryFlag ? <CountryFlag aria-hidden="true" /> : undefined}
      extraFacts={
        data.cityRegion ? (
          <div>
            <dt>{t("members.cityRegion")}</dt>
            <dd>{data.cityRegion}</dd>
          </div>
        ) : undefined
      }
      gallery={gallery}
      onEdit={() => setEditing(true)}
      saving={saving}
      editor={
        editing ? (
          <OwnProfileEditor
            name={profile.nickname}
            profile={ownProfile}
            status={status}
            avatarSrc={preview ?? pictureUri}
            avatar={
              !preview && !pictureUri ? (
                <AvatarIcon
                  avatar={profile.avatar ?? "other"}
                  moderator={profile.role === "moderator"}
                  large
                />
              ) : undefined
            }
            images={[
              ...(savedPhoto.current.photo || savedPhoto.current.picture
                ? ["avatar.webp"]
                : []),
              ...(selected.current.picture &&
              !selected.current.picture.startsWith("photo:")
                ? ["generated.webp"]
                : []),
            ]}
            photoSrc={
              photoPreview ??
              (savedPhoto.current.picture ? pictureUri : undefined)
            }
            imageVersion={0}
            imageError=""
            imageAdapter={adapter}
            onImagesChanged={async () => {}}
            onSavingChange={setSaving}
            onClose={finishEditor}
            onSave={async (name, next) => {
              const nickname = normalizeNickname(name);
              if (!nickname) throw new Error("invalid_nickname");
              let picture = selected.current.picture;
              if (selected.current.photo) {
                const token =
                  profile.role === "moderator" ? staffToken : account?.token;
                if (!token) throw new Error("invalid_token");
                picture = await uploadProfilePhoto(
                  token,
                  selected.current.photo,
                  profile.role === "moderator",
                );
              }
              const changes: ProfileChanges = {
                ...(nickname !== profileRef.current.nickname
                  ? { nickname }
                  : {}),
                ...(avatarFor(next.gender) !== profileRef.current.avatar
                  ? { avatar: avatarFor(next.gender) }
                  : {}),
                ...(next.birthDate !== profileRef.current.birthDate
                  ? { birthDate: next.birthDate ?? null }
                  : {}),
                ...(picture && picture !== profileRef.current.picture
                  ? { picture }
                  : {}),
              };
              if (Object.keys(changes).length) {
                const result = await saveRef.current(changes);
                if (!result.ok) throw new Error(result.error);
              }
              const result = await request({
                action: "save-profile",
                bio: next.about,
                interests: next.hobbies,
                languages: next.languages,
                cityRegion: data.cityRegion,
                country: next.country,
                openTo: next.openTo,
                interestedIn: next.interestedIn,
                sexualInterests: next.sexualInterests,
              });
              if (result.kind !== "profile") throw new Error("unavailable");
              setData(result.profile);
            }}
          />
        ) : undefined
      }
    />
  );
}
