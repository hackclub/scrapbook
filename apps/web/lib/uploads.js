export const UPLOAD_HOST = 'scrapbook.hackclub-assets.com'

export function ownedUploadKey(value, accountId) {
  if (!accountId) return null
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:' || url.hostname !== UPLOAD_HOST) return null
    const key = decodeURIComponent(url.pathname.slice(1))
    return key.startsWith(`web/${accountId}/`) && !key.split('/').includes('..')
      ? key
      : null
  } catch {
    return null
  }
}
