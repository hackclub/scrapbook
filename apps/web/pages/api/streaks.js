import prisma from '../../lib/prisma'
import { profileAvatar } from '../../lib/cachet'
import { cacheList } from '../../lib/cache-control'
import { publicUsername } from '../../lib/public-username'

export const getUserStreaks = async () => {
  try {
    const streaks = await prisma.accounts.findMany({
      where: {
        bannedAt: null,
        maxStreaks: {
          gt: 0
        }
      },
      select: {
        id: true,
        username: true,
        slackID: true,
        avatar: true,
        streakCount: true,
        maxStreaks: true
      }
    })
    // Ensure values are JSON-serializable (no undefined)
    return streaks.map(user => ({
      id: user.id ?? null,
      username: publicUsername(user) ?? null,
      slackID: user.slackID ?? null,
      avatar: profileAvatar(user),
      streakCount: user.streakCount ?? 0,
      maxStreaks: user.maxStreaks ?? 0
    }))
  } catch (err) {
    throw Error(err)
  }
}

export default async (req, res) => {
  try {
    const streaks = await getUserStreaks()
    cacheList(res)
    res.json(streaks)
  } catch {
    res.status(404).json([])
  }
}
