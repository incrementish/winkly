export function publicIdentityTag(guestId: string): string;
export function splitMentions<T extends { guestId: string; nickname: string }>(
  text: string,
  people: readonly T[],
): (string | { mention: T; text: string })[];
