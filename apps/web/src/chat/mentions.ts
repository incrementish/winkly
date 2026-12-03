import type { Partner } from "./direct";
import { publicIdentityTag } from "../identity";
export { splitMentions } from "../../../../shared/mentionResolution.mjs";

export function mentionLabel(person: Partner, _people: Partner[]): string {
  return `${person.nickname}#${publicIdentityTag(person.guestId)}`;
}

// The longest nickname the server allows, which bounds how much text after an "@" can still be somebody's name.
export const MAX_NAME_LENGTH = 24;
const MAX_SUGGESTIONS = 8;

// Who the query could be: the names that begin with it first, then the names that have it somewhere inside. A space
// after the name counts, so a name already written in full does not bring the list back.
export function suggestMentions(people: Partner[], query: string): Partner[] {
  const needle = query.toLowerCase();
  const lower = (person: Partner) => person.nickname.toLowerCase();
  const starts = people.filter((person) => lower(person).startsWith(needle));
  const contains = people.filter(
    (person) =>
      !lower(person).startsWith(needle) && lower(person).includes(needle),
  );

  return [...starts, ...contains].slice(0, MAX_SUGGESTIONS);
}
