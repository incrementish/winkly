import { Pencil, RotateCw, Save, UserPlus, X } from "lucide-react";
import {
  useEffect,
  useEffectEvent,
  useState,
  type ReactNode,
  type SubmitEvent,
} from "react";
import { useTranslation } from "react-i18next";

import type { Account } from "../../../account";
import {
  AccountError,
  fetchStaffSession,
  uploadProfilePhoto,
} from "../../../api";
import { AVATARS, PLAIN_AVATAR } from "../../../chat/avatar";
import { randomPicture } from "../../../chat/picture";
import type { ActionResult, Session } from "../../../chat/types";
import { useRetryCountdown } from "../../../chat/useRetryCountdown";
import { normalizeNickname, normalizeUsername } from "../../../nickname";
import {
  MAX_AGE,
  MIN_AGE,
  readBirthDate,
  type ProfileChanges,
} from "../../../profile";
import {
  ProviderLabel,
  AccountProviders,
} from "../../auth/AccountOptions/AccountOptions";
import { AccountSection } from "../../auth/AccountSection/AccountSection";
import { AvatarIcon, GenderLabel } from "../Avatar/Avatar";
import { Button } from "../../ui/Button/Button";
import { useMemberFeatures } from "../MemberFeatures/MemberFeatures";
import { useOwnProfileFeatures } from "../MemberFeatures/memberFeaturesContext";
import { ErrorAlert } from "../../ui/ErrorAlert/ErrorAlert";
import { Field } from "../../ui/Field/Field";
import { SectionHeading } from "../../ui/Typography/Typography";
import { Modal, useModalViewTransition } from "../../ui/Modal/Modal";
import {
  AvatarPicker,
  NameAndBirthDate,
  PicturePicker,
} from "../ProfileFields/ProfileFields";
import { useReloadUiContext } from "../../../reloadUi";
import { useKept } from "../../../useKept";
import { useTabText, writeTabDraft } from "../../../tabDraft";
import { ProfilePhotoCrop } from "../ProfilePhotoCrop/ProfilePhotoCrop";
import { ProfileHeader } from "../../../../components/people/ProfileDialog/ProfileHeader";
import { ProfileFacts } from "../../../../components/people/ProfileDialog/ProfileFacts";
import { ProfileDetails } from "../../../../components/people/ProfileDialog/ProfileDetails";
import { pictureUri } from "../../../chat/pictureImage";
import {
  profilePhotoKey,
  profilePhotoSrcSet,
} from "../../../../../../shared/profilePhotos.mjs";
import { LiveOwnProfile } from "../LiveOwnProfile/LiveOwnProfile";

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
  accountSettings = false,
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
  accountSettings?: boolean;
}) {
  const { t } = useTranslation();
  const memberFeatures = useOwnProfileFeatures();
  const features =
    (memberFeatures?.simulationFavoritesOnly && profile.role !== "moderator") ||
    memberFeatures?.guestMode
      ? null
      : memberFeatures;

  if (!creation && !accountSettings && features && profile.role !== "guest")
    return (
      <LiveOwnProfile
        open={open}
        onClose={onClose}
        profile={profile}
        account={account}
        staffToken={staffToken}
        onSave={onSave}
        features={features}
      />
    );

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t(
        creation
          ? "account.claimTitle"
          : accountSettings
            ? "profile.accountSettings"
            : "profile.title",
      )}
      closable
      titleHidden={!creation && !accountSettings}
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
          accountSettings={accountSettings}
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
  accountSettings,
}: {
  profile: ProfileSubject;
  onSave: (changes: ProfileChanges) => Promise<ActionResult>;
  account: Account | null;
  onDelete: () => Promise<void>;
  onCreateAccount?: () => void;
  staffToken?: string;
  onPasswordChanged?: () => void;
  accountSettings: boolean;
}) {
  const { t } = useTranslation();
  const memberFeatures = useMemberFeatures();
  const features =
    memberFeatures?.simulationFavoritesOnly || memberFeatures?.guestMode
      ? null
      : memberFeatures;
  const activateSimulation = useEffectEvent(() => {
    if (!accountSettings && features?.simulation && !features.simulationActive)
      features.toggleSimulation?.();
  });
  useEffect(() => {
    activateSimulation();
  }, [accountSettings, features?.simulation]);
  const ui = useReloadUiContext();
  const changeView = useModalViewTransition();
  const [localEditing, setLocalEditing] = useState(false);
  const [identityEditing, setIdentityEditing] = useState(false);
  const [editorVisited, setEditorVisited] = useState(
    ui?.dialog === "profile-edit",
  );
  const [accountAction, setAccountAction] = useState(false);
  const [providerAction, setProviderAction] = useState(false);
  const [usernameEditing, setUsernameEditing] = useState(false);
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
    if (value) setEditorVisited(true);
    changeView(() => {
      if (ui) ui.setDialog(value ? "profile-edit" : "profile");
      else setLocalEditing(value);
    });
  };

  const settings = (
    <div className="space-y-4">
      {usernameEditing && account?.username && (
        <UsernameForm
          username={account.username}
          onSave={onSave}
          onDone={() => setUsernameEditing(false)}
        />
      )}
      {!usernameEditing &&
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
            {profile.role === "member" && account?.username && (
              <Button icon={Pencil} onClick={() => setUsernameEditing(true)}>
                {t("profile.editUsername")}
              </Button>
            )}
          </div>
        )}
      {!usernameEditing &&
        !accountAction &&
        (profile.role === "moderator" ? staffToken : account?.token) && (
          <AccountProviders
            token={
              (profile.role === "moderator" ? staffToken : account?.token)!
            }
            onActionChange={setProviderAction}
            separated={!providerAction}
          />
        )}
      {!usernameEditing && !providerAction && profile.role !== "guest" && (
        <AccountSection
          account={account ?? undefined}
          staffToken={profile.role === "moderator" ? staffToken : undefined}
          staffUsername={staff?.session?.email}
          canDelete={profile.role === "member" && Boolean(account)}
          onEdit={undefined}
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
  if (accountSettings) return settings;

  return (
    <>
      <div hidden={editing}>
        <ProfileSummary
          profile={profile}
          showFacts={!features}
          onEdit={() => setEditing(true)}
          onCreateAccount={
            onCreateAccount ? () => changeView(onCreateAccount) : undefined
          }
        />
        {features ? (
          <ProfileDetails>
            {features.ownProfile(<ProfileFactList profile={profile} />)}
            <button
              type="button"
              className="w-full rounded-lg border-0 bg-surface-notification px-4 py-2 text-white hover:brightness-115"
              onClick={() => setEditing(true)}
            >
              {t("profile.edit")}
            </button>
          </ProfileDetails>
        ) : profile.role !== "guest" ? (
          <button
            type="button"
            className="mt-5 w-full rounded-lg border-0 bg-surface-notification px-4 py-2 text-white hover:brightness-115"
            onClick={() => setEditing(true)}
          >
            {t("profile.edit")}
          </button>
        ) : null}
      </div>
      {features && editorVisited && (
        <div hidden={!editing || identityEditing} className="space-y-5">
          <ProfileSummary
            profile={profile}
            showFacts={false}
            onEdit={() => setIdentityEditing(true)}
          />
          <Button icon={Pencil} onClick={() => setIdentityEditing(true)}>
            {t("profile.editIdentity")}
          </Button>
          {features.profileEditor}
          <Button onClick={() => setEditing(false)}>{t("profile.done")}</Button>
        </div>
      )}
      {editing && (!features || identityEditing) && (
        <ProfileForm
          profile={profile}
          username={profile.role === "member" ? account?.username : undefined}
          uploadToken={profile.role === "member" ? account?.token : undefined}
          onSave={onSave}
          onDone={() => {
            if (features) setIdentityEditing(false);
            else setEditing(false);
          }}
        />
      )}
    </>
  );
}

function UsernameForm({
  username,
  onSave,
  onDone,
}: {
  username: string;
  onSave: (changes: ProfileChanges) => Promise<ActionResult>;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const [value, setValue] = useState(username);
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);
  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        const next = normalizeUsername(value);
        if (!next) return setError("invalid_username");
        if (next === username) return onDone();
        setSaving(true);
        setError(undefined);
        void onSave({ username: next })
          .then((result) => {
            if (result.ok) onDone();
            else setError(result.error);
          })
          .catch((cause: unknown) => {
            console.error("Could not save username:", cause);
            setError("connection");
          })
          .finally(() => setSaving(false));
      }}
    >
      <Field
        id="account-settings-username"
        label={t("account.register.username")}
        hint={t("account.register.usernameHint")}
        value={value}
        maxLength={24}
        invalid={error === "invalid_username" || error === "reserved_username"}
        required
        autoComplete="username"
        onChange={(event) => {
          setValue(event.target.value.replace(/\s/g, ""));
          setError(undefined);
        }}
      />
      <ErrorAlert code={error ?? null} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" icon={Save} loading={saving}>
          {t("profile.save")}
        </Button>
        <Button type="button" icon={X} disabled={saving} onClick={onDone}>
          {t("nickname.cancel")}
        </Button>
      </div>
    </form>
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
  showFacts = true,
  onEdit,
  onCreateAccount,
}: {
  profile: ProfileSubject;
  showFacts?: boolean;
  onEdit: () => void;
  onCreateAccount?: () => void;
}) {
  const { t } = useTranslation();
  const moderator = profile.role === "moderator";
  return (
    <div className="@container space-y-4">
      <ProfileHeader
        avatar={
          <AvatarIcon
            avatar={profile.avatar ?? PLAIN_AVATAR}
            picture={profile.picture}
            moderator={moderator}
            large
          />
        }
      >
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
      </ProfileHeader>

      {showFacts && (
        <div className="border-0 border-t border-solid border-border-divider pt-5">
          <ProfileFactList profile={profile} />
        </div>
      )}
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

function ProfileFactList({ profile }: { profile: ProfileSubject }) {
  const { t } = useTranslation();
  return (
    <ProfileFacts>
      <div>
        <dt>{t("profile.age")}</dt>
        <dd>
          {profile.age === undefined ? t("profile.notGiven") : profile.age}
        </dd>
      </div>
      <div>
        <dt>{t("profile.gender")}</dt>
        <dd>
          <GenderLabel avatar={profile.avatar ?? PLAIN_AVATAR} />
        </dd>
      </div>
    </ProfileFacts>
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
