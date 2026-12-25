import { compact, map } from 'lodash-es'
import { emojiUrl } from '../../lib/cachet'
import prisma from '../../lib/prisma'
import { publicProfile } from '../../lib/public-profile'
import { olderThan, postCursor, postLimit } from '../../lib/pagination'
import { cacheFeed } from '../../lib/cache-control'

export function exclude(object, keys) {
  if (!object) return {}
  return Object.entries(object).reduce((filteredObject, [key, value]) => {
    if (!keys.includes(key)) {
      filteredObject[key] = value
    }

    return filteredObject
  }, {})
}

const isBrokenMediaURL = value =>
  typeof value === 'string' &&
  /^https?:\/\//.test(value) &&
  /(?:^|[-_/])undefined(?:$|[./?])/i.test(value)

export const getRawPosts = async (max = null, params = {}, api = false) => {
  // joining every post to its author to check this is far slower
  const banned = await prisma.accounts.findMany({
    where: { bannedAt: { not: null } },
    select: { id: true }
  })
  const opts = {
    orderBy: [{ postTime: 'desc' }, { id: 'desc' }],
    include: {
      emojiReactions: {
        include: {
          EmojiType: true
        }
      }
    },
    ...params,
    where: {
      AND: [
        { accountsID: { not: null, notIn: banned.map(({ id }) => id) } },
        params?.where ?? {}
      ]
    }
  }
  opts.take = postLimit(max)
  try {
    const updates = await prisma.updates.findMany(opts)
    return updates
  } catch (err) {
    throw Error(err)
  }
}

export const formatTS = ts => (ts ? new Date(ts * 1000).toISOString() : null)

export const transformReactions = (raw = []) =>
  compact(
    raw.map(emoji => {
      try {
        const { name, emojiSource } = emoji.EmojiType
        if (name === 'aom') return null
        const image = !emojiSource || /^(https?|alias):/.test(emojiSource)
        return {
          name,
          usersReacted: emoji.usersReacted,
          ...(image ? { url: emojiUrl(name) } : { char: emojiSource })
        }
      } catch {
        return null
      }
    })
  )

export const transformPost = p => {
  return {
    id: p.id,
    cursor: postCursor(p),
    user: publicProfile(
      p.user
        ? {
            ...p.user,
            avatar: isBrokenMediaURL(p.user.avatar) ? null : p.user.avatar
          }
        : {}
    ),
    timestamp: p.messageTimestamp || null,
    slackUrl: p.messageTimestamp
      ? `https://hackclub.slack.com/archives/${p.channel}/p${p.messageTimestamp
          .toString()
          .replace('.', '')
          .padEnd(16, '0')}`
      : null,
    postedAt: p.messageTimestamp
      ? formatTS(p.messageTimestamp)
      : new Date(p.postTime).toISOString(),
    text: p.text != null ? p.text : '',
    attachments: Array.isArray(p.attachments)
      ? p.attachments.filter(
          url => typeof url === 'string' && !isBrokenMediaURL(url)
        )
      : [],
    mux: Array.isArray(p.muxPlaybackIDs)
      ? p.muxPlaybackIDs.filter(
          id => typeof id === 'string' && id.trim().length > 0
        )
      : [],
    reactions: transformReactions(p.emojiReactions) || []
  }
}

export const withUsers = async posts => {
  const users = await prisma.accounts.findMany({
    where: {
      OR: [
        { id: { in: compact(map(posts, 'accountsID')) } },
        { slackID: { in: compact(map(posts, 'accountsSlackID')) } }
      ]
    }
  })
  const byId = new Map(users.map(user => [user.id, user]))
  const bySlackID = new Map(users.map(user => [user.slackID, user]))
  return posts.map(post => ({
    ...post,
    user:
      byId.get(post.accountsID) ||
      (post.accountsSlackID && bySlackID.get(post.accountsSlackID)) ||
      null
  }))
}

export const getPosts = async (where = {}, max = null, api = false) => {
  try {
    const posts = await withUsers(await getRawPosts(max, { where }, api))
    return posts.map(p => transformPost(p))
  } catch (e) {
    throw Error(e)
  }
}

export default async (req, res) => {
  try {
    let where = olderThan(req.query.before)
    if (req.query.gt) {
      where = {
        ...where,
        postTime: {
          gt: new Date(req.query.gt * 1000) // multiply by 1000 to get timestamp
        }
      }
    }

    const posts = await getPosts(
      where,
      req.query.max ? Number(req.query.max) : 200
    )
    cacheFeed(res)
    res.json(posts)
  } catch {
    res.status(404).json([])
  }
}
