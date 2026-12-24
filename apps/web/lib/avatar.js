import { createHash } from 'node:crypto'
import { UPLOAD_HOST } from './uploads'

export const SITE_IMAGES = 'https://scrapbook.hackclub.com/api/cachet/'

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
  const { protocol, hostname, href } = new URL(value)
  if (href.startsWith(SITE_IMAGES)) return true
  return protocol === 'https:' && AVATAR_HOSTS.has(hostname)
}
