export function galleryThumbnailUrl(src: string) {
  if (!/^\/__prototype-images\/[1-5]\.webp(?:\?|$)/.test(src)) return src;
  return `${src}${src.includes("?") ? "&" : "?"}size=thumbnail`;
}
