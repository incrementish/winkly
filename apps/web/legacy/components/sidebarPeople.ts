import type {
  MemberProfile,
  MemberReply,
} from "../../../../shared/memberProtocol.mjs";
import { parseAvatar, PLAIN_AVATAR } from "../chat/avatar";
import type { DirectThread, Partner } from "../chat/direct";
import type { Member } from "../chat/useChat";

type Chat = Extract<MemberReply, { kind: "private-chats" }>["chats"][number];
type BlockedPerson = Extract<
  MemberReply,
  { kind: "blocked" }
>["people"][number];
export interface SidebarPerson {
  person: Partner;
  inRoom: boolean;
  thread?: DirectThread;
  chat?: Chat;
  blockedPerson?: BlockedPerson;
  profile?: MemberProfile;
  favorite: boolean;
  blocked: boolean;
}

export function sidebarPeople({
  members,
  threads,
  chats,
  favorites,
  blocked,
  reports = [],
  blockedPeople = [],
  simulationPerson,
}: {
  members: Member[];
  threads: DirectThread[];
  chats: Chat[];
  favorites: MemberProfile[];
  blocked: BlockedPerson[];
  reports?: { target: string; nickname: string }[];
  blockedPeople?: Partner[];
  simulationPerson?: (target: string) => Member | undefined;
}): SidebarPerson[] {
  const rows = new Map<string, SidebarPerson>();
  const roomPerson = (member: Member): Partner => ({
    guestId: member.guestId,
    nickname: member.nickname,
    role: member.role ?? "guest",
    avatar: member.avatar ?? PLAIN_AVATAR,
    ...(member.picture ? { picture: member.picture } : {}),
    ...(member.age === undefined ? {} : { age: member.age }),
  });
  const get = (person: Partner) => {
    let row = rows.get(person.guestId);
    if (!row) {
      row = { person, inRoom: false, favorite: false, blocked: false };
      rows.set(person.guestId, row);
    }
    return row;
  };
  for (const member of members) {
    const person = roomPerson(member);
    const row = get(person);
    row.person = person;
    row.inRoom = true;
  }
  for (const thread of threads) {
    if (!thread.hidden) get(thread).thread = thread;
  }
  for (const person of blockedPeople) get(person);
  const fromProfile = (profile: MemberProfile) => {
    const simulated = simulationPerson?.(profile.id);
    const person = simulated
      ? roomPerson(simulated)
      : {
          guestId: profile.id,
          nickname: profile.nickname,
          role: profile.favoritable ? ("member" as const) : ("guest" as const),
          avatar: parseAvatar(profile.avatar),
          ...(profile.picture ? { picture: profile.picture } : {}),
          ...(profile.age === null ? {} : { age: profile.age }),
        };
    const row = get(person);
    row.profile = profile;
    row.blocked ||= profile.blocked;
    return row;
  };
  for (const chat of chats) fromProfile(chat.profile).chat = chat;
  for (const profile of favorites) fromProfile(profile).favorite = true;
  for (const person of blocked) {
    const row = fromProfile(person.profile);
    row.blocked = true;
    row.blockedPerson = person;
  }
  for (const report of reports) {
    const simulated = simulationPerson?.(report.target);
    get(
      simulated
        ? roomPerson(simulated)
        : {
            guestId: report.target,
            nickname: report.nickname,
            role: report.target.startsWith("m-") ? "member" : "guest",
            avatar: PLAIN_AVATAR,
          },
    ).blocked = true;
  }
  return [...rows.values()].map((row) => ({
    ...row,
    favorite: row.favorite && !row.blocked,
  }));
}
