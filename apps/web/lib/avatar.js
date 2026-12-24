import { createHash } from 'node:crypto'

const AVATAR_HOSTS = new Set([
  'avatars.slack-edge.com',
  'cachet.hackclub.com',
  'dl.airtable.com',
  'i.imgur.com',
  'scrapbook-into-the-redwoods.s3.amazonaws.com',
  'scrapbook-into-the-redwoods.s3.us-east-1.amazonaws.com',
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
