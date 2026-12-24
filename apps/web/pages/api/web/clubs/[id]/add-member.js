import { requireServerAuthSession } from '../../../../../lib/auth-session'
import prisma from '../../../../../lib/prisma'

export default async (req, res) => {
  const session = await requireServerAuthSession(req, res)
  if (!session) return

  const clubId = req.query.id
  if (
    !session.user.ClubMember.some(
      member => member.clubId === clubId && member.admin
    )
  )
    return res.status(403).json({ error: true, message: 'Forbidden' })

  const username =
    typeof req.body?.username === 'string'
      ? req.body.username.trim().replace(/^@/, '')
      : ''
  if (!username)
    return res.status(400).json({ error: true, message: 'Missing username' })

  try {
    const account = await prisma.accounts.findUnique({
      where: { username },
      select: { id: true, ClubMember: { where: { clubId } } }
    })
    if (!account)
      return res
        .status(404)
        .json({ error: true, message: 'No Scrapbook user has that username' })
    if (account.ClubMember.length)
      return res
        .status(409)
        .json({ error: true, message: 'They are already in this club' })

    await prisma.clubMember.create({
      data: { clubId, accountId: account.id, admin: req.body.admin === true }
    })
    return res.json({ added: true })
  } catch {
    return res.status(500).json({ error: true })
  }
}
