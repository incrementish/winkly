export function publicIdentityTag(guestId) {
  const match =
    /^(m-|mod-)?([a-f\d]{32}|[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12})$/i.exec(
      guestId,
    );
  if (!match?.[2]) {
    const bytes = new TextEncoder().encode(guestId);
    const hex = Array.from(bytes, (byte) =>
      byte.toString(16).padStart(2, "0"),
    ).join("");
    return `X${BigInt(`0x01${hex}`).toString(36).toUpperCase()}`;
  }
  const prefix = match[1] === "m-" ? "M" : match[1] === "mod-" ? "S" : "G";
  return `${prefix}${BigInt(`0x${match[2].replace(/-/g, "")}`)
    .toString(36)
    .toUpperCase()
    .padStart(25, "0")}`;
}

export function splitMentions(text, people) {
  const owners = new Map();
  for (const person of people) {
    const key = person.nickname.normalize("NFKC").toLowerCase();
    const ids = owners.get(key) ?? new Set();
    ids.add(person.guestId);
    owners.set(key, ids);
  }
  const longestFirst = [...people]
    .filter(
      (person) =>
        person.nickname !== "" &&
        owners.get(person.nickname.normalize("NFKC").toLowerCase())?.size === 1,
    )
    .sort((a, b) => b.nickname.length - a.nickname.length);
  const pieces = [];
  let plain = 0;

  for (let at = text.indexOf("@"); at !== -1; at = text.indexOf("@", at + 1)) {
    if (at > 0 && !/\s/.test(text.charAt(at - 1))) continue;
    const tagged =
      /^([\p{L}\p{N} _.-]{2,24})#([A-Z0-9]+)(?![\p{L}\p{N}])/iu.exec(
        text.slice(at + 1),
      );
    if (tagged?.[2]) {
      const tag = tagged[2].toLowerCase();
      const person = people.find(
        (candidate) =>
          publicIdentityTag(candidate.guestId).toLowerCase() === tag,
      );
      if (person) {
        const end = at + 1 + tagged[0].length;
        if (at > plain) pieces.push(text.slice(plain, at));
        pieces.push({ mention: person, text: text.slice(at, end) });
        plain = end;
        at = end - 1;
      }
      continue;
    }
    const found = longestFirst.find((person) => {
      const end = at + 1 + person.nickname.length;
      return (
        text.slice(at + 1, end).toLowerCase() ===
          person.nickname.toLowerCase() &&
        !/[\p{L}\p{N}#]/u.test(text.charAt(end))
      );
    });
    if (!found) continue;
    const end = at + 1 + found.nickname.length;
    if (at > plain) pieces.push(text.slice(plain, at));
    pieces.push({ mention: found, text: text.slice(at, end) });
    plain = end;
    at = end - 1;
  }
  if (plain < text.length) pieces.push(text.slice(plain));
  return pieces;
}
