import { getRawPosts, transformPost, withUsers } from '../../posts'
import prisma from '../../../../lib/prisma'
import { publicProfile } from '../../../../lib/public-profile'
import { hasEmail } from '../../../../lib/public-username'
import { enrichPublicProfile } from '../../../../lib/cachet'
import { cacheFeed } from '../../../../lib/cache-control'

export const transformProfile = publicProfile

export const getProfile = async (value, field = 'username') => {
  if (field === 'username' && hasEmail(value)) return null
  let where = { bannedAt: null }

  where[field] = value

  const opts = {
    where
  }

  try {
    const user = await enrichPublicProfile(
      transformProfile(
        (await prisma.accounts.findFirst(opts)) ||
          (field === 'username' && typeof value === 'string'
            ? (await prisma.accounts.findFirst({
                where: {
                  bannedAt: null,
                  username: {
                    equals: value.replace(/[\\%_]/g, '\\$&'),
                    mode: 'insensitive'
                  }
                },
                orderBy: { id: 'asc' }
              })) ||
              (await prisma.accounts.findFirst({
                where: {
                  bannedAt: null,
                  OR: [{ slackID: value }, { id: value }]
                }
              }))
            : null)
      )
    )
    return user
  } catch {
    return {}
  }
}

export const getPosts = async (user, max = null) => {
  const allUpdates = await getRawPosts(max, {
    where: {
      OR: [
        { accountsID: user.id },
        ...(user.slackID ? [{ accountsSlackID: user.slackID }] : [])
      ]
    }
  })

  if (!allUpdates) {
    // console.error('Could not fetch posts');
  }

  return allUpdates.map(p => transformPost(p))
}

export const getMentions = async user => {
  try {
    const account = await prisma.accounts.findUnique({
      where: { id: user.id },
      select: { username: true }
    })
    const names = new Set([user.username, account?.username].filter(Boolean))
    const allUpdates = await getRawPosts(null, {
      where: {
        OR: [...names].map(name => ({ text: { contains: `@${name} ` } }))
      }
    })

    if (!allUpdates) {
      // console.error('Could not fetch posts');
    }

    const mentions = (await withUsers(allUpdates))
      .filter(p => p.user)
      .map(p => transformPost(p))

    return mentions
  } catch {
    return []
  }
}

export default async (req, res) => {
  const profile = await getProfile(req.query.username)

  if (!profile?.slackID && !profile?.username)
    return res.status(404).json({ status: 404, error: 'Cannot locate user' })

  let webring = []

  if (profile.webring) {
    webring = (
      await Promise.all(profile.webring.map(id => getProfile(id, 'slackID')))
    ).filter(Boolean)
  }

  const posts =
    (await getPosts(profile, req.query.max ? Number(req.query.max) : null)) ||
    []
  cacheFeed(res)
  res.json({ profile, webring, posts })
}
