import { requireServerAuthSession } from '../../../../lib/auth-session'
import prisma from '../../../../lib/prisma'
import { deletePostFiles } from '../../../../lib/post-files'
import { ownedUploadKey } from '../../../../lib/uploads'

export default async (req, res) => {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST'])
    return res.status(405).json({ error: true, message: 'Method Not Allowed' })
  }

  const session = await requireServerAuthSession(req, res)
  if (!session) return

  try {
    const id = req.body?.id
    if (!id || typeof id !== 'string') {
      return res
        .status(400)
        .json({ error: true, message: 'Missing or invalid post id' })
    }

    const update = await prisma.updates.findUnique({
      where: { id },
      select: {
        id: true,
        accountsID: true,
        accountsSlackID: true,
        messageTimestamp: true,
        attachments: true,
        muxAssetIDs: true,
        ClubUpdate: { select: { clubId: true } }
      }
    })

    if (!update) {
      return res.status(404).json({ error: true, message: 'Post not found' })
    }

    const isOwnerByAccountId =
      !!update.accountsID && update.accountsID === session.user.id
    const isOwnerBySlackId =
      !!update.accountsSlackID &&
      !!session.user.slackID &&
      update.accountsSlackID === session.user.slackID

    let isClubAdmin = false
    if (update.ClubUpdate?.clubId) {
      const adminMembership = await prisma.clubMember.findFirst({
        where: {
          clubId: update.ClubUpdate.clubId,
          accountId: session.user.id,
          admin: true
        },
        select: { id: true }
      })
      isClubAdmin = !!adminMembership
    }

    const { admin } = session.user
    if (!isOwnerByAccountId && !isOwnerBySlackId && !isClubAdmin && !admin) {
      return res.status(403).json({ error: true, message: 'Forbidden' })
    }

    await prisma.$transaction([
      prisma.emojiReactions.deleteMany({ where: { updateId: update.id } }),
      prisma.updates.delete({ where: { id: update.id } }),
      ...(admin
        ? [
            prisma.postReport.updateMany({
              where: { updateId: update.id, resolvedAt: null },
              data: {
                resolvedAt: new Date(),
                resolvedById: session.user.id,
                resolution: 'deleted'
              }
            })
          ]
        : [])
    ])

    // old web posts can point at files that belong to someone else
    await deletePostFiles({
      ...update,
      attachments: update.attachments.filter(
        url =>
          admin ||
          update.messageTimestamp ||
          ownedUploadKey(url, update.accountsID)
      )
    })

    return res.status(200).json({ message: 'Post Deleted' })
  } catch {
    // console.error('Error deleting post:', e);
    return res
      .status(500)
      .json({ error: true, message: 'Internal Server Error' })
  }
}
