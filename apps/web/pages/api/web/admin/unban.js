import { requireAdmin } from '../../../../lib/auth-session'
import prisma from '../../../../lib/prisma'

export default async (req, res) => {
  const session = await requireAdmin(req, res)
  if (!session) return

  if (typeof req.body?.accountId !== 'string' || !req.body.accountId)
    return res.status(400).json({ error: true, message: 'Invalid account' })

  const { count } = await prisma.accounts.updateMany({
    where: { id: req.body.accountId, bannedAt: { not: null } },
    data: { bannedAt: null, banReason: null }
  })
  if (!count)
    return res
      .status(404)
      .json({ error: true, message: 'That account is not banned' })
  return res.json({ unbanned: true })
}
