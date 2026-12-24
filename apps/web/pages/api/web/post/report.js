import { requireServerAuthSession } from '../../../../lib/auth-session'
import prisma from '../../../../lib/prisma'

const MAX_REPORTS_PER_HOUR = 10

export default async (req, res) => {
  const session = await requireServerAuthSession(req, res)
  if (!session) return

  const { id, reason } = req.body ?? {}
  if (
    typeof id !== 'string' ||
    typeof reason !== 'string' ||
    !reason.trim() ||
    reason.length > 1000
  )
    return res
      .status(400)
      .json({ error: true, message: 'Tell us what is wrong with this post' })

  try {
    const { status, ...body } = await prisma.$transaction(async tx => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${session.user.id}, 0))`

      const post = await tx.updates.findUnique({
        where: { id },
        select: { text: true, accountsID: true }
      })
      if (!post) return { status: 404, error: true, message: 'Post not found' }
      if (post.accountsID === session.user.id)
        return {
          status: 400,
          error: true,
          message: "You can't report your own post"
        }

      const reporterId = session.user.id
      if (
        await tx.postReport.findUnique({
          where: { updateId_reporterId: { updateId: id, reporterId } }
        })
      )
        return { status: 200, reported: true }

      const recent = await tx.postReport.count({
        where: {
          reporterId,
          createdAt: { gte: new Date(Date.now() - 60 * 60 * 1000) }
        }
      })
      if (recent >= MAX_REPORTS_PER_HOUR)
        return {
          status: 429,
          error: true,
          message: 'Too many reports, try again in an hour'
        }

      await tx.postReport.create({
        data: {
          updateId: id,
          authorId: post.accountsID,
          reporterId,
          reason: reason.trim(),
          postText: post.text ?? ''
        }
      })
      return { status: 200, reported: true }
    })
    return res.status(status).json(body)
  } catch (error) {
    console.error('Could not save report:', error)
    return res
      .status(500)
      .json({ error: true, message: 'Could not send your report' })
  }
}
