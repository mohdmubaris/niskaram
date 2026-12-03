/** Profile picture if the person added one, otherwise their emoji avatar. Use inside an `.avatar` box. */
export function Av({ p }: { p: { avatar?: string; photo?: string; name?: string } }) {
  if (p.photo) return <img className="av-img" src={p.photo} alt={p.name ? `${p.name}’s photo` : ''} loading="lazy" decoding="async" />
  return <>{p.avatar || '🙂'}</>
}

/**
 * Turns a picked image into a small square JPEG (centre-cropped, 192×192, ~10–20 KB) so it can be
 * stored right on the profile without any file storage.
 */
export async function photoFromFile(file: File, size = 192): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('not-image')
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url })
    const s = Math.min(img.naturalWidth, img.naturalHeight)
    const c = document.createElement('canvas')
    c.width = c.height = size
    const ctx = c.getContext('2d')!
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, size, size)
    return c.toDataURL('image/jpeg', 0.82)
  } finally {
    URL.revokeObjectURL(url)
  }
}
