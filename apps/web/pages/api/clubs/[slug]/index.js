import { getRawPosts, transformPost, withUsers } from '../../posts'
import prisma from '../../../../lib/prisma'
import { identicon } from '../../../../lib/avatar'
import { profileAvatar } from '../../../../lib/cachet'
import { cacheFeed } from '../../../../lib/cache-control'

export const getClub = async (value, field = 'slug') => {
  let where = {}
  where[field] = value

  const opts = {
    where,
    include: {
      members: {
        where: { account: { bannedAt: null } },
        include: {
          account: {
            select: {
              avatar: true,
              slackID: true,
              username: true,
              id: true,
              _count: { select: { updates: true } }
            }
          }
        }
      }
    }
  }

  try {
    let club = await prisma.club.findFirst(opts)
    club.members = club.members.map(member => ({
      ...member,
      account: {
        ...member.account,
        avatar: profileAvatar(member.account) || identicon(member.account.id),
        updates: member.account._count.updates
      }
    }))
    return club && club?.slug ? club : {}
  } catch {
    return {}
  }
}

export const getPosts = async (club, max = null) => {
  try {
    const allUpdates = await getRawPosts(max, {
      where: {
        ClubUpdate: {
          clubId: club.id
        }
      }
    })

    if (!allUpdates) {
      // console.error('Could not fetch posts');
    }

    const clubUpdates = (await withUsers(allUpdates))
      .filter(p => p.user)
      .map(p => transformPost(p))

    return clubUpdates
  } catch {
    return []
  }
}

export default async (req, res) => {
  const club = await getClub(req.query.slug)
  if (!club?.name)
    return res.status(404).json({ status: 404, error: 'Cannot locate club' })
  const posts =
    (await getPosts(club, req.query.max ? Number(req.query.max) : null)) || []
  cacheFeed(res)
  res.json({ club, posts })
}
