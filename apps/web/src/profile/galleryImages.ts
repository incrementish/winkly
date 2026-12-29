export function galleryThumbnailUrl(src: string) {
  if (
    !/\/gallery-images\/[a-f0-9]{32}\.webp\?|^\/__prototype-images\/[1-5]\.webp(?:\?|$)/.test(
      src,
    )
  )
    return src;
  return `${src}${src.includes("?") ? "&" : "?"}size=thumbnail`;
}
