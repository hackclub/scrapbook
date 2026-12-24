import { map } from 'lodash-es'
import prisma from '../../lib/prisma'
import { cacheList } from '../../lib/cache-control'

export const getUsernames = async () => {
  try {
    const usernames = await prisma.accounts
      .findMany({ where: { bannedAt: null }, select: { username: true } })
      .then(u => map(u, 'username'))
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
