import { requireAdmin } from '../../../../lib/auth-session'
import { deletePostFiles } from '../../../../lib/post-files'
import prisma from '../../../../lib/prisma'

export default async (req, res) => {
  const session = await requireAdmin(req, res)
  if (!session) return

  const { reportId, deletePost, ban, banReason } = req.body ?? {}
  if (
    typeof reportId !== 'string' ||
    typeof deletePost !== 'boolean' ||
    typeof ban !== 'boolean' ||
    (ban &&
      (typeof banReason !== 'string' ||
        !banReason.trim() ||
        banReason.length > 1000))
  )
    return res.status(400).json({ error: true, message: 'Invalid action' })

  const report = await prisma.postReport.findUnique({
    where: { id: reportId },
    include: { author: { select: { id: true, admin: true } } }
  })
  if (!report)
    return res.status(404).json({ error: true, message: 'Report not found' })
  if (report.resolvedAt)
    return res
      .status(409)
      .json({ error: true, message: 'Someone already handled this report' })
  if (ban && !report.author)
    return res
      .status(400)
      .json({ error: true, message: 'The author no longer has an account' })
  if (ban && report.author.admin)
    return res
      .status(400)
      .json({ error: true, message: "Admins can't be banned" })

  const now = new Date()
  const resolution =
    [deletePost && 'deleted', ban && 'banned'].filter(Boolean).join(' + ') ||
    'dismissed'

  const post = await prisma.$transaction(async tx => {
    await tx.postReport.updateMany({
      where: { updateId: report.updateId, resolvedAt: null },
      data: { resolvedAt: now, resolvedById: session.user.id, resolution }
    })
    if (ban) {
      await tx.accounts.update({
        where: { id: report.author.id },
        data: { bannedAt: now, banReason: banReason.trim() }
      })
      await tx.session.deleteMany({ where: { userId: report.author.id } })
    }
    if (!deletePost) return null
    const existing = await tx.updates.findUnique({
      where: { id: report.updateId },
      select: { attachments: true, muxAssetIDs: true }
    })
    if (!existing) return null
    await tx.emojiReactions.deleteMany({ where: { updateId: report.updateId } })
    await tx.updates.delete({ where: { id: report.updateId } })
    return existing
  })

  return res.json({
    resolution,
    filesFailed: post ? await deletePostFiles(post) : 0
  })
}
