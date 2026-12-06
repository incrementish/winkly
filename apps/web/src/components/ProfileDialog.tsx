import { Tab, TabGroup, TabList, TabPanel, TabPanels } from "@headlessui/react";
import { Pencil, RotateCw, Save, UserPlus, X } from "lucide-react";
import {
  useEffect,
  useEffectEvent,
  useState,
  type ReactNode,
  type SubmitEvent,
} from "react";
import { useTranslation } from "react-i18next";

import type { Account } from "../account";
import { AccountError, fetchStaffSession, uploadProfilePhoto } from "../api";
import { AVATARS, PLAIN_AVATAR } from "../chat/avatar";
import { randomPicture } from "../chat/picture";
import type { ActionResult, Session } from "../chat/types";
import { useRetryCountdown } from "../chat/useRetryCountdown";
import { normalizeNickname, normalizeUsername } from "../nickname";
import {
  MAX_AGE,
  MIN_AGE,
  readBirthDate,
  type ProfileChanges,
} from "../profile";
import { ProviderLabel, AccountProviders } from "./AccountOptions";
import { AccountSection } from "./AccountSection";
import { AvatarIcon, GenderLabel } from "./Avatar";
import { Button } from "./Button";
import { useMemberFeatures } from "./MemberFeatures";
import { ErrorAlert } from "./ErrorAlert";
import { Field } from "./Field";
import { SectionHeading } from "./Typography";
import { Modal, useModalViewTransition } from "./Modal";
import { AvatarPicker, NameAndBirthDate, PicturePicker } from "./ProfileFields";
import { useReloadUiContext } from "../reloadUi";
import { useKept } from "../useKept";
import { useTabText, writeTabDraft } from "../tabDraft";
import { ProfilePhotoCrop } from "./ProfilePhotoCrop";
import { pictureUri } from "../chat/pictureImage";
import {
  profilePhotoKey,
  profilePhotoSrcSet,
} from "../../../../shared/profilePhotos.mjs";

// Who somebody is shown as: a guest or an account in a room, or an account in the lobby.
export type ProfileSubject = Pick<
  Session,
  "role" | "admin" | "nickname" | "avatar" | "picture" | "age" | "birthDate"
>;

// Who you are, in a modal on top of the page, the same in the lobby and in a room.
export function ProfileDialog({
  open,
  onClose,
  profile,
  onSave,
  account,
  onDelete,
  onCreateAccount,
  staffToken,
  onPasswordChanged,
  creation,
}: {
  open: boolean;
  onClose: () => void;
  profile: ProfileSubject;
  onSave: (changes: ProfileChanges) => Promise<ActionResult>;
  // Who is signed in, or null for a guest, who can make an account by connecting a provider.
  account: Account | null;
  onDelete: () => Promise<void>;
  onCreateAccount?: () => void;
  staffToken?: string;
  onPasswordChanged?: () => void;
  creation?: ReactNode;
}) {
  const { t } = useTranslation();
  const memberFeatures = useMemberFeatures();
  const features =
    memberFeatures?.simulationFavoritesOnly || memberFeatures?.guestMode
      ? null
      : memberFeatures;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t(creation ? "account.claimTitle" : "profile.title")}
      closable
      size={features && !creation ? "wide" : "default"}
    >
      {creation ?? (
        <ProfileBody
          profile={profile}
          onSave={onSave}
          account={account}
          onDelete={onDelete}
          onCreateAccount={onCreateAccount}
          staffToken={staffToken}
          onPasswordChanged={onPasswordChanged}
        />
      )}
    </Modal>
  );
}

// Starts as the profile and goes back to it; it is only mounted while the modal is open.
function ProfileBody({
  profile,
  onSave,
  account,
  onDelete,
  onCreateAccount,
  staffToken,
  onPasswordChanged,
}: {
  profile: ProfileSubject;
  onSave: (changes: ProfileChanges) => Promise<ActionResult>;
  account: Account | null;
  onDelete: () => Promise<void>;
  onCreateAccount?: () => void;
  staffToken?: string;
  onPasswordChanged?: () => void;
}) {
  const { t } = useTranslation();
  const memberFeatures = useMemberFeatures();
  const features =
    memberFeatures?.simulationFavoritesOnly || memberFeatures?.guestMode
      ? null
      : memberFeatures;
  const activateSimulation = useEffectEvent(() => {
    if (features?.simulation && !features.simulationActive)
      features.toggleSimulation?.();
  });
  useEffect(() => {
    activateSimulation();
  }, [features?.simulation]);
  const ui = useReloadUiContext();
  const changeView = useModalViewTransition();
  const [localEditing, setLocalEditing] = useState(false);
  const [selectedTab, setSelectedTab] = useState(0);
  const [settingsVisited, setSettingsVisited] = useState(
    ui?.dialog === "profile-edit",
  );
  const [accountAction, setAccountAction] = useState(false);
  const [providerAction, setProviderAction] = useState(false);
  const [staffAttempt, setStaffAttempt] = useState(0);
  const [staffResult, setStaffResult] = useState<{
    token: string;
    session?: Awaited<ReturnType<typeof fetchStaffSession>>;
    error?: string;
  }>();
  const staff = staffResult?.token === staffToken ? staffResult : undefined;
  const signInProvider =
    profile.role === "moderator"
      ? (staff?.session?.provider ?? "password")
      : account?.provider;
  useEffect(() => {
    if (!staffToken) return;
    let cancelled = false;
    void fetchStaffSession(staffToken)
      .then((session) => {
        if (!cancelled)
          setStaffResult({
            token: staffToken,
            session,
            ...(!session.email ? { error: "unavailable" } : {}),
          });
      })
      .catch((cause) => {
        if (!cancelled)
          setStaffResult({
            token: staffToken,
            error: cause instanceof Error ? cause.message : "connection",
          });
      });
    return () => {
      cancelled = true;
    };
  }, [staffToken, staffAttempt]);
  const editing =
    useKept(
      ui
        ? ui.dialog === "profile-edit"
          ? true
          : ui.dialog === "profile"
            ? false
            : null
        : localEditing,
    ) ?? false;
  const setEditing = (value: boolean) => {
    changeView(() => {
      if (ui) ui.setDialog(value ? "profile-edit" : "profile");
      else setLocalEditing(value);
    });
  };

  if (editing && !features) {
    return (
      <ProfileForm
        profile={profile}
        username={profile.role === "member" ? account?.username : undefined}
        uploadToken={profile.role === "member" ? account?.token : undefined}
        onSave={onSave}
        onDone={() => setEditing(false)}
      />
    );
  }

  const settings = (
    <div className="space-y-4">
      {!accountAction && !providerAction && (
        <div className="space-y-5">
          {editing ? (
            <ProfileForm
              profile={profile}
              username={
                profile.role === "member" ? account?.username : undefined
              }
              uploadToken={
                profile.role === "member" ? account?.token : undefined
              }
              onSave={onSave}
              onDone={() => setEditing(false)}
            />
          ) : features ? (
            <Button icon={Pencil} onClick={() => setEditing(true)}>
              {t("profile.edit")}
            </Button>
          ) : (
            <ProfileSummary
              profile={profile}
              account={account}
              staffProvider={staff?.session?.provider}
              privateDetails={!features}
              onEdit={() => setEditing(true)}
              onCreateAccount={
                onCreateAccount ? () => changeView(onCreateAccount) : undefined
              }
            />
          )}
          {features && <div hidden={editing}>{features.profileEditor}</div>}
        </div>
      )}
      {features &&
        !accountAction &&
        !providerAction &&
        profile.role !== "guest" && (
          <div className="border-t border-neutral-700/60 pt-5">
            <SectionHeading>{t("account.title")}</SectionHeading>
            <p className="mt-1 text-xs text-neutral-400">
              {t("profile.privateAccount")}
            </p>
            <dl className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
              {profile.role === "member" && account?.username && (
                <Detail label={t("account.register.username")}>
                  {account.username}
                </Detail>
              )}
              {signInProvider && (
                <Detail label={t("profile.signedInWith")}>
                  <ProviderLabel provider={signInProvider} />
                </Detail>
              )}
            </dl>
          </div>
        )}
      {!accountAction &&
        !editing &&
        (profile.role === "moderator" ? staffToken : account?.token) && (
          <AccountProviders
            token={
              (profile.role === "moderator" ? staffToken : account?.token)!
            }
            onActionChange={setProviderAction}
            separated={!providerAction}
          />
        )}
      {!providerAction && profile.role !== "guest" && (
        <AccountSection
          account={account ?? undefined}
          staffToken={profile.role === "moderator" ? staffToken : undefined}
          staffUsername={staff?.session?.email}
          canDelete={profile.role === "member" && Boolean(account)}
          onEdit={features ? undefined : () => setEditing(true)}
          onDelete={onDelete}
          separated={!accountAction}
          onActionChange={setAccountAction}
          onPasswordChanged={onPasswordChanged}
        />
      )}
      {staff?.error && (
        <div className="space-y-2">
          <ErrorAlert code={staff.error} />
          <Button
            icon={RotateCw}
            onClick={() => setStaffAttempt((value) => value + 1)}
          >
            {t("notifications.retry")}
          </Button>
        </div>
      )}
    </div>
  );
  if (!features) return settings;

  return (
    <TabGroup
      selectedIndex={editing ? 1 : selectedTab}
      onChange={(index) => {
        if (editing && index === 0) setEditing(false);
        if (index === 1) setSettingsVisited(true);
        setSelectedTab(index);
      }}
    >
      <TabList
        className="mb-5 flex gap-1 border-b border-neutral-700/60"
        aria-label={t("profile.title")}
      >
        {[t("profile.info"), t("settings.title")].map((label) => (
          <Tab
            key={label}
            className="border-b-2 border-transparent px-4 py-3 text-sm text-neutral-400 outline-none hover:text-neutral-100 focus-visible:outline-2 focus-visible:outline-indigo-400 data-selected:border-indigo-400 data-selected:text-neutral-100"
          >
            {label}
          </Tab>
        ))}
      </TabList>
      <TabPanels>
        <TabPanel className="space-y-5 outline-none">
          <ProfileSummary
            profile={profile}
            account={account}
            privateDetails={false}
            onEdit={() => {
              setSelectedTab(1);
              setSettingsVisited(true);
              setEditing(true);
            }}
          />
          {features.ownProfile}
        </TabPanel>
        <TabPanel unmount={false} className="outline-none">
          {(settingsVisited || editing) && settings}
        </TabPanel>
      </TabPanels>
    </TabGroup>
  );
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-neutral-400">{label}</dt>
      <dd className="min-w-0 wrap-anywhere">{children}</dd>
    </>
  );
}

function ProfileSummary({
  profile,
  account,
  staffProvider,
  privateDetails = true,
  onEdit,
  onCreateAccount,
}: {
  profile: ProfileSubject;
  account: Account | null;
  staffProvider?: string;
  privateDetails?: boolean;
  onEdit: () => void;
  onCreateAccount?: () => void;
}) {
  const { t } = useTranslation();
  const moderator = profile.role === "moderator";
  const username = profile.role === "member" ? account?.username : undefined;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4">
        <AvatarIcon
          avatar={profile.avatar ?? PLAIN_AVATAR}
          picture={profile.picture}
          moderator={moderator}
          large
        />
        <div className="min-w-0">
          <p
            className={`text-2xl font-semibold wrap-break-word ${moderator ? "text-green-400" : ""}`}
          >
            {profile.nickname}
          </p>
          {profile.role === "guest" && (
            <p className="text-xs text-neutral-400">{t("account.guest")}</p>
          )}
          {profile.role === "member" && (
            <p className="mt-1 text-xs text-neutral-400">
              {t("identity.member")}
            </p>
          )}
          {moderator && (
            <p className="text-xs font-semibold text-green-400">
              {t(profile.admin ? "profile.adminRole" : "room.moderatorBadge")}
            </p>
          )}
        </div>
      </div>

      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        {privateDetails && username && (
          <Detail label={t("account.register.username")}>{username}</Detail>
        )}
        <Detail label={t("profile.gender")}>
          <GenderLabel avatar={profile.avatar ?? PLAIN_AVATAR} />
        </Detail>
        <Detail label={t("profile.age")}>
          {profile.age === undefined
            ? t("profile.notGiven")
            : t("profile.years", { count: profile.age })}
        </Detail>
        {privateDetails && (moderator || account) && (
          <Detail label={t("profile.signedInWith")}>
            <ProviderLabel
              provider={
                moderator ? (staffProvider ?? "password") : account!.provider
              }
            />
          </Detail>
        )}
      </dl>
      {profile.role === "guest" && (
        <div className="flex flex-wrap gap-2">
          <Button icon={Pencil} onClick={onEdit}>
            {t("profile.edit")}
          </Button>
          {profile.role === "guest" && onCreateAccount && (
            <Button icon={UserPlus} onClick={onCreateAccount}>
              {t("account.claimTitle")}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

function ProfileForm({
  profile,
  username,
  uploadToken,
  onSave,
  onDone,
}: {
  profile: ProfileSubject;
  username?: string;
  uploadToken?: string;
  onSave: (changes: ProfileChanges) => Promise<ActionResult>;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  // An account's name is a display name; a guest's is a nickname.
  const account = profile.role !== "guest";
  const draftKey = `profile:${profile.role}:${profile.nickname}`;
  const [usernameText, setUsernameText] = useTabText(
    `${draftKey}:username`,
    username ?? "",
  );
  const [name, setName] = useTabText(`${draftKey}:name`, profile.nickname);
  const [initialPicture] = useState(() => profile.picture ?? randomPicture());
  const [picture, setPicture] = useTabText(
    `${draftKey}:picture`,
    initialPicture,
  );
  const [avatarText, setAvatar] = useTabText(
    `${draftKey}:avatar`,
    profile.avatar ?? PLAIN_AVATAR,
  );
  const avatar = AVATARS.find((value) => value === avatarText) ?? PLAIN_AVATAR;
  const [birthDateText, setBirthDateText] = useTabText(
    `${draftKey}:birthDate`,
    profile.birthDate ?? "",
  );
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<ActionResult & { ok: false }>();
  const [photo, setPhoto] = useState<Blob>();
  const [photoSelected, setPhotoSelected] = useState(false);
  const [photoError, setPhotoError] = useState<string>();
  const [uploadedPicture, setUploadedPicture] = useState(() =>
    profilePhotoKey(picture)
      ? picture
      : profilePhotoKey(profile.picture)
        ? profile.picture
        : undefined,
  );
  const [photoPreview, setPhotoPreview] = useState<string>();
  const uploadedPhotoUri = pictureUri(uploadedPicture);
  useEffect(() => {
    if (!photo) {
      setPhotoPreview(undefined);
      return;
    }
    const url = URL.createObjectURL(photo);
    setPhotoPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);
  useRetryCountdown(failure, setFailure);

  const nickname = normalizeNickname(name);
  const nextUsername = normalizeUsername(usernameText);
  const birthDate = readBirthDate(birthDateText);

  function finish() {
    for (const field of [
      "username",
      "name",
      "picture",
      "avatar",
      "age",
      "birthDate",
    ])
      writeTabDraft(`${draftKey}:${field}`, undefined);
    onDone();
  }

  async function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    const form = event.currentTarget;
    setTouched(true);

    if (username && !nextUsername) {
      form.querySelector<HTMLInputElement>("#profile-username")?.focus();
      return;
    }
    if (!nickname || !birthDate.ok) return;

    let nextPicture = picture;
    if (photo && photoSelected && uploadToken) {
      setSaving(true);
      try {
        nextPicture = await uploadProfilePhoto(uploadToken, photo);
        setPicture(nextPicture);
        setUploadedPicture(nextPicture);
        setPhoto(undefined);
        setPhotoSelected(false);
      } catch (error) {
        setSaving(false);
        setFailure({
          ok: false,
          error: error instanceof AccountError ? error.code : "connection",
        });
        return;
      }
    }
    const changes: ProfileChanges = {
      ...(username && nextUsername && nextUsername !== username
        ? { username: nextUsername }
        : {}),
      ...(nickname === profile.nickname ? {} : { nickname }),
      ...(nextPicture !== profile.picture ? { picture: nextPicture } : {}),
      ...(avatar === (profile.avatar ?? PLAIN_AVATAR) ? {} : { avatar }),
      ...(birthDate.birthDate === profile.birthDate
        ? {}
        : { birthDate: birthDate.birthDate ?? null }),
    };

    if (Object.keys(changes).length === 0) return finish();

    setSaving(true);
    const result = await onSave(changes);

    if (result.ok) finish();
    else {
      setSaving(false);
      setFailure(result);
      if (result.error === "display_name_cooldown")
        form.querySelector<HTMLInputElement>("#profile-nickname")?.focus();
      else if (
        result.error === "reserved_username" ||
        result.error === "invalid_username"
      )
        form.querySelector<HTMLInputElement>("#profile-username")?.focus();
    }
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="space-y-4">
      {username && (
        <Field
          id="profile-username"
          label={t("account.register.username")}
          value={usernameText}
          autoComplete="username"
          maxLength={24}
          required
          hint={t("account.register.usernameHint")}
          error={
            failure?.error === "reserved_username" ||
            failure?.error === "invalid_username"
              ? t(`errors.${failure.error}`)
              : touched && !nextUsername
                ? t("errors.invalid_username")
                : undefined
          }
          invalid={
            (touched && !nextUsername) ||
            failure?.error === "reserved_username" ||
            failure?.error === "invalid_username"
          }
          onChange={(event) => {
            setUsernameText(event.target.value.replace(/\s/g, ""));
            if (
              failure?.error === "reserved_username" ||
              failure?.error === "invalid_username"
            )
              setFailure(undefined);
          }}
        />
      )}
      <NameAndBirthDate
        nicknameId="profile-nickname"
        ageId="profile-age"
        nickname={name}
        onNicknameChange={(value) => {
          setName(value);
          if (
            normalizeNickname(value) === profile.nickname ||
            failure?.error === "reserved_nickname" ||
            failure?.error === "invalid_nickname"
          )
            setFailure(undefined);
        }}
        invalidNickname={
          (touched && !nickname) ||
          failure?.error === "reserved_nickname" ||
          failure?.error === "invalid_nickname" ||
          (failure?.error === "display_name_cooldown" &&
            nickname !== profile.nickname)
        }
        nicknameError={
          failure?.error === "reserved_nickname" ||
          failure?.error === "invalid_nickname"
            ? t(`errors.${failure.error}`)
            : failure?.error === "display_name_cooldown" &&
                nickname !== profile.nickname
              ? t("errors.display_name_cooldown", {
                  hours: Math.floor((failure.retryAfterSeconds ?? 0) / 3600),
                  minutes: Math.floor(
                    ((failure.retryAfterSeconds ?? 0) % 3600) / 60,
                  ),
                  seconds: (failure.retryAfterSeconds ?? 0) % 60,
                })
              : undefined
        }
        nicknameLabel={account ? t("account.register.displayName") : undefined}
        nicknameHint={
          account
            ? `${t("account.register.displayNameHint")}${profile.role === "member" ? ` ${t("profile.displayNameCooldown")}` : ""}`
            : undefined
        }
        birthDate={birthDateText}
        onBirthDateChange={setBirthDateText}
        invalidAge={touched && !birthDate.ok}
        autoComplete="off"
      />

      <PicturePicker
        value={photo && photoSelected ? undefined : picture}
        onChange={(value) => {
          setPicture(value);
          setPhotoSelected(false);
          setPhotoError(undefined);
        }}
        name="profile-picture"
        firstOption={
          uploadToken && (
            <ProfilePhotoCrop
              onApply={(value) => {
                setPhoto(value);
                setPhotoSelected(true);
              }}
              disabled={saving}
              preview={photoPreview ?? uploadedPhotoUri}
              previewSrcSet={
                !photoPreview && uploadedPhotoUri
                  ? profilePhotoSrcSet(uploadedPhotoUri)
                  : undefined
              }
              selected={photo ? photoSelected : picture === uploadedPicture}
              onSelect={() => {
                if (photo) setPhotoSelected(true);
                else if (uploadedPicture) setPicture(uploadedPicture);
              }}
              onError={setPhotoError}
              name="profile-picture"
            />
          )
        }
      />
      <AvatarPicker value={avatar} onChange={setAvatar} name="profile-avatar" />

      <ErrorAlert
        code={
          photoError ??
          (failure &&
          ![
            "reserved_username",
            "invalid_username",
            "reserved_nickname",
            "invalid_nickname",
            "display_name_cooldown",
          ].includes(failure.error)
            ? failure.error === "rate_limited"
              ? "profile_rate_limited"
              : failure.error
            : null)
        }
        values={{
          seconds:
            failure?.error === "display_name_cooldown"
              ? (failure.retryAfterSeconds ?? 0) % 60
              : failure?.retryAfterSeconds,
          hours: Math.floor((failure?.retryAfterSeconds ?? 0) / 3600),
          minutes: Math.floor(((failure?.retryAfterSeconds ?? 0) % 3600) / 60),
          min: MIN_AGE,
          max: MAX_AGE,
        }}
      />

      <div className="modal-actions flex justify-end gap-2">
        <Button variant="ghost" icon={X} onClick={finish} disabled={saving}>
          {t("nickname.cancel")}
        </Button>
        <Button type="submit" variant="primary" icon={Save} loading={saving}>
          {t("profile.save")}
        </Button>
      </div>
    </form>
  );
}
