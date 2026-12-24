import { createHash } from 'node:crypto'
import { UPLOAD_HOST } from './uploads'

const AVATAR_HOSTS = new Set([
  'avatars.slack-edge.com',
  'cachet.hackclub.com',
  'dl.airtable.com',
  'i.imgur.com',
  UPLOAD_HOST,
  'secure.gravatar.com',
  'www.gravatar.com'
])

export const identicon = id =>
  id
    ? `https://www.gravatar.com/avatar/${createHash('sha256').update(id).digest('hex')}?d=identicon&r=pg`
    : ''

export function isAvatarUrl(value) {
  if (!URL.canParse(value)) return false
  const { protocol, hostname } = new URL(value)
  return (
    protocol === 'https:' &&
    (AVATAR_HOSTS.has(hostname) ||
      /^cloud-[a-z0-9]+-hack-club-bot\.vercel\.app$/.test(hostname))
  )
}
