import { getRawPosts, transformPost, withUsers } from '../../posts'
import prisma from '../../../../lib/prisma'
import { publicProfile } from '../../../../lib/public-profile'
import { enrichPublicProfile } from '../../../../lib/cachet'

export const transformProfile = publicProfile

export const getProfile = async (value, field = 'username') => {
  let where = { bannedAt: null }

  where[field] = value

  const opts = {
    where
  }

  try {
    const user = await enrichPublicProfile(
      transformProfile(await prisma.accounts.findFirst(opts))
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
        {
          Accounts: { username: user.username }
        },
        user.slackID
          ? {
              accountsSlackID: user.slackID
            }
          : {
              accountsID: user.id
            }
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
    const allUpdates = await getRawPosts(null, {
      where: {
        text: { contains: `@${user.username} ` }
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
  res.json({ profile, webring, posts })
}
