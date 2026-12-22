import type { ReactNode } from "react";
import { DialogTitle } from "@headlessui/react";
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

function InterestList({ title, items }: { title: string; items: string[] }) {
  return (
    <section>
      <h3 className="text-caption font-bold text-text-muted">{title}</h3>
      <ul className="mt-2 flex list-none flex-wrap gap-1.5 p-0">
        {items.map((item) => (
          <li
            key={item}
            className="rounded-full bg-surface-tab-selected px-2.5 py-1.5 text-label text-text-tab-selected"
          >
            {item}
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
}) {
  return (
    <DialogFrame
      open={open}
      onClose={onClose}
      panelClassName="person-profile w-dialog-profile text-center wrap-anywhere"
    >
      <DialogClose />
      <div className="flex items-center gap-4 pr-11 text-left">
        {avatarSrc && (
          <span className="profile-avatar relative block size-avatar-large shrink-0 [&_.status-dot]:size-4 [&_.status-dot]:border-surface-raised">
            <img
              className="size-avatar-large rounded-full bg-avatar-placeholder"
              src={avatarSrc}
              alt=""
            />
            {presence && <PresenceDot presence={presence} />}
          </span>
        )}
        <div className="min-w-0">
          <DialogTitle className="text-dialog-title">{displayName}</DialogTitle>
          {status && (
            <p className="mt-1.5! text-label text-text-muted">{status}</p>
          )}
        </div>
      </div>
      {profile && (
        <div className="profile-details mt-6 grid gap-5 text-left">
          <section>
            <h3 className="text-caption font-bold text-text-muted">About</h3>
            <p className="mt-1.5! text-body leading-normal text-text-primary">
              {profile.about}
            </p>
          </section>
          <dl className="m-0 grid grid-cols-2 gap-4 [&_dt]:text-caption [&_dt]:font-bold [&_dt]:text-text-muted [&_dd]:m-0 [&_dd]:mt-1.5 [&_dd]:text-body [&_dd]:leading-dialog-fact">
            {age !== undefined && (
              <div>
                <dt>Age</dt>
                <dd>{age}</dd>
              </div>
            )}
            {gender && genderIcon && (
              <div>
                <dt>Gender</dt>
                <dd className="flex items-center gap-inline-compact [&_svg]:shrink-0">
                  {genderIcon}
                  {gender}
                </dd>
              </div>
            )}
            <div>
              <dt>Country</dt>
              <dd className="flex items-center gap-inline-compact [&_svg]:h-3 [&_svg]:w-5 [&_svg]:shrink-0 [&_svg]:rounded-xs">
                {countryFlag}
                {profile.country}
              </dd>
            </div>
            <div>
              <dt>Languages</dt>
              <dd>{profile.languages.join(", ")}</dd>
            </div>
          </dl>
          <InterestList title="Open to" items={profile.openTo} />
          <InterestList title="Interested in" items={profile.interestedIn} />
          <InterestList
            title="Sexual interests"
            items={profile.sexualInterests}
          />
          <InterestList title="Hobbies" items={profile.hobbies} />
        </div>
      )}
    </DialogFrame>
  );
}
