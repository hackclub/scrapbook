import { SITE_IMAGES } from './avatar'

const CACHE_TTL_MS = 5 * 60 * 1000
const lookups = new Map()
const validSlackId = id =>
  typeof id === 'string' && /^[UW][A-Z0-9]{8,}$/.test(id)
const validEmoji = name =>
  typeof name === 'string' && /^[^\s:/\\?#.]{1,100}$/.test(name)

// gravatar urls contain an md5 of the email, the other hosts are gone or go stale
const REPLACED_AVATARS =
  /^https:\/\/([^/]*\.)?(slack-edge\.com|gravatar\.com|airtable\.com|amazonaws\.com|vercel\.app|cachet\.hackclub\.com)\//

export function profileAvatar(profile) {
  const avatar = profile?.avatar
  if (
    validSlackId(profile?.slackID) &&
    (!avatar || REPLACED_AVATARS.test(avatar) || avatar.startsWith(SITE_IMAGES))
  )
    return `${SITE_IMAGES}users/${profile.slackID}.png`
  return avatar || null
}

export const emojiUrl = name =>
  `${SITE_IMAGES}emojis/${encodeURIComponent(name)}.png`

function lookup(path, timeout) {
  const cached = lookups.get(path)
  if (cached && cached.expires > Date.now()) return cached.promise

  const promise = (async () => {
    try {
      const response = await fetch(`https://cachet.hackclub.com/${path}`, {
        redirect: 'error',
        signal: AbortSignal.timeout(timeout),
        headers: {
          Accept: 'application/json',
          'User-Agent': 'Scrapbook (+https://scrapbook.hackclub.com)'
        }
      })
      return {
        status: response.status,
        data: response.ok ? await response.json() : null
      }
    } catch {
      lookups.delete(path)
      return { status: 0, data: null }
    }
  })()
  if (lookups.size >= 2048) lookups.delete(lookups.keys().next().value)
  lookups.set(path, { promise, expires: Date.now() + CACHE_TTL_MS })
  return promise
}

export async function getCachetProfile(slackID) {
  if (!validSlackId(slackID)) return null
  const { status, data } = await lookup(`users/${slackID}`, 1500)
  // 202 is an uncached placeholder, not enrichment data.
  if (status !== 200 || (data?.userId || data?.id) !== slackID) return null
  return {
    displayName:
      typeof data.displayName === 'string'
        ? data.displayName.slice(0, 200)
        : null,
    pronouns:
      typeof data.pronouns === 'string' ? data.pronouns.slice(0, 200) : null
  }
}

export async function getCachetImage(type, id) {
  let path
  if (type === 'users' && validSlackId(id)) path = `users/${id}`
  if (type === 'emojis' && validEmoji(id))
    path = `emojis/${encodeURIComponent(id)}`
  if (!path) return { status: 404 }
  const { status, data } = await lookup(path, 5000)
  const url = data?.imageUrl
  return { status, url: url?.startsWith?.('https://') ? url : null }
}

export async function enrichPublicProfile(profile) {
  if (!profile) return profile
  const cached = await getCachetProfile(profile.slackID)
  if (!cached) return profile
  return {
    ...profile,
    displayName: cached.displayName || profile.username,
    pronouns: profile.pronouns || cached.pronouns
  }
}
