export const ROOM_CATEGORIES = [
  "casual",
  "dating",
  "naughty",
  "men",
  "women",
  "trans",
];

export const ROOM_CATEGORY_LABELS = {
  casual: "Casual",
  dating: "Dating",
  naughty: "Naughty",
  men: "Men",
  women: "Women",
  trans: "Trans & non-binary",
};

export function sortCategoryRooms(rooms, language) {
  const collator = new Intl.Collator(language);
  return [...rooms].sort(
    (a, b) =>
      Number(Boolean(a.isRegion)) - Number(Boolean(b.isRegion)) ||
      (a.displayOrder ?? Number.MAX_SAFE_INTEGER) -
        (b.displayOrder ?? Number.MAX_SAFE_INTEGER) ||
      collator.compare(a.name, b.name),
  );
}
