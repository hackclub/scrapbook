import { GetObjectCommand } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import {
  getServerAuthSession,
  requireServerAuthSession
} from '../../../../lib/auth-session'
import prisma from '../../../../lib/prisma'
import s3, { EXPORT_BUCKET } from '../../../../lib/s3'

const COOLDOWN_MS = 24 * 60 * 60 * 1000

function describe(job) {
  if (!job || (job.status === 'ready' && job.expiresAt < new Date()))
    return { status: 'none', canRequest: true }
  const { status, expiresAt, updatedAt } = job
  return {
    status,
    expiresAt,
    canRequest:
      status === 'failed' ||
      (status === 'ready' && Date.now() - updatedAt > COOLDOWN_MS)
  }
}

export default async (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store')
  const reading = req.method === 'GET'
  const session = reading
    ? await getServerAuthSession(req)
    : await requireServerAuthSession(req, res)
  if (!session) {
    if (reading) res.status(401).json({ error: true, message: 'Unauthorized' })
    return
  }

  const accountId = session.user.id
  try {
    const current = describe(
      await prisma.profileExport.findUnique({ where: { accountId } })
    )

    if (reading && req.query.download !== undefined) {
      if (current.status !== 'ready')
        return res
          .status(404)
          .json({ error: true, message: 'There is no export to download' })
      const command = new GetObjectCommand({
        Bucket: EXPORT_BUCKET,
        Key: `${accountId}.zip`,
        ResponseContentDisposition:
          'attachment; filename="scrapbook-export.zip"'
      })
      return res.redirect(
        302,
        await getSignedUrl(s3, command, { expiresIn: 300 })
      )
    }

    if (reading || !current.canRequest) return res.json(current)

    const fresh = {
      status: 'pending',
      attempts: 0,
      requestedAt: new Date(),
      expiresAt: null
    }
    return res.json(
      describe(
        await prisma.profileExport.upsert({
          where: { accountId },
          create: { accountId, ...fresh },
          update: fresh
        })
      )
    )
  } catch (error) {
    console.error('Could not handle export:', error)
    return res
      .status(500)
      .json({ error: true, message: 'Could not load your export' })
  }
}
