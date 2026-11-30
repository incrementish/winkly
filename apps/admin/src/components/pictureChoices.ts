export const pictureStyles = ['lorelei', 'pixel-art', 'critters', 'thumbs'] as const
export type PictureStyle = (typeof pictureStyles)[number]

export function pictureChoices() {
  const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789'
  return Array.from({ length: 7 }, (_, index) => {
    const bytes = crypto.getRandomValues(new Uint8Array(10))
    return `${pictureStyles[index % pictureStyles.length]}:${Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join('')}`
  })
}
