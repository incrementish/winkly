import type { ReactNode } from "react";
import {
  CloseButton,
  Dialog,
  DialogBackdrop,
  DialogPanel,
  DialogTitle,
} from "@headlessui/react";
import { X } from "lucide-react";
import { DialogScrollArea } from "../../layout/DialogScrollArea/DialogScrollArea";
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
      <h3>{title}</h3>
      <ul className="profile-interests">
        {items.map((item) => (
          <li key={item}>{item}</li>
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
    <Dialog open={open} onClose={onClose} className="profile-dialog">
      <DialogBackdrop className="profile-backdrop" />
      <DialogScrollArea>
        <DialogPanel className="profile-panel person-profile">
          <CloseButton className="dialog-close" aria-label="Close">
            <X size={20} aria-hidden="true" />
          </CloseButton>
          <div className="flex items-center gap-4 pr-11 text-left">
            {avatarSrc && (
              <span className="profile-avatar relative block size-avatar-large shrink-0">
                <img className="profile-picture" src={avatarSrc} alt="" />
                {presence && <PresenceDot presence={presence} />}
              </span>
            )}
            <div className="min-w-0">
              <DialogTitle>{displayName}</DialogTitle>
              {status && <p className="profile-status">{status}</p>}
            </div>
          </div>
          {profile && (
            <div className="profile-details mt-6 grid gap-5 text-left">
              <section>
                <h3>About</h3>
                <p>{profile.about}</p>
              </section>
              <dl className="profile-facts m-0 grid grid-cols-2 gap-4">
                {age !== undefined && (
                  <div>
                    <dt>Age</dt>
                    <dd>{age}</dd>
                  </div>
                )}
                {gender && genderIcon && (
                  <div>
                    <dt>Gender</dt>
                    <dd className="profile-fact-value">
                      {genderIcon}
                      {gender}
                    </dd>
                  </div>
                )}
                <div>
                  <dt>Country</dt>
                  <dd className="profile-fact-value profile-country">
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
              <InterestList
                title="Interested in"
                items={profile.interestedIn}
              />
              <InterestList
                title="Sexual interests"
                items={profile.sexualInterests}
              />
              <InterestList title="Hobbies" items={profile.hobbies} />
            </div>
          )}
        </DialogPanel>
      </DialogScrollArea>
    </Dialog>
  );
}
