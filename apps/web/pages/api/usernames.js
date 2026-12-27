import prisma from '../../lib/prisma'
import { cacheList } from '../../lib/cache-control'
import { publicUsername } from '../../lib/public-username'

export const getUsernames = async () => {
  try {
    const usernames = await prisma.accounts
      .findMany({
        where: { bannedAt: null },
        select: { id: true, slackID: true, username: true }
      })
      .then(accounts => accounts.map(publicUsername))
    return usernames
  } catch (err) {
    throw Error(err)
  }
}

export default async (req, res) => {
  try {
    const usernames = await getUsernames()
    cacheList(res)
    res.json(usernames)
  } catch {
    res.status(404).json([])
  }
}
