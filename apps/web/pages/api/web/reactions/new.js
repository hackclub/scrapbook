import prisma from '../../../../lib/prisma'
import { requireServerAuthSession } from '../../../../lib/auth-session'

export default async (req, res) => {
  const session = await requireServerAuthSession(req, res)
  if (!session) return

  const { post, emoji, emojiName } = req.query
  if (
    typeof post !== 'string' ||
    typeof emojiName !== 'string' ||
    !/^[^/:?#]{1,100}$/.test(emojiName)
  )
    return res.status(400).json({ error: true, message: 'Invalid reaction' })

  try {
    const known = await prisma.emojiType.findUnique({
      where: { name: emojiName },
      select: { name: true }
    })
    if (
      !known &&
      (typeof emoji !== 'string' || !/^\p{RGI_Emoji}$/v.test(emoji))
    )
      return res.status(400).json({ error: true, message: 'Unknown emoji' })

    if (!known)
      await prisma.emojiType.create({
        data: { name: emojiName, emojiSource: emoji }
      })

    const existing = await prisma.emojiReactions.findFirst({
      where: { updateId: post, emojiTypeName: emojiName }
    })
    if (existing?.usersReacted.includes(session.user.id))
      return res.json(existing)

    res.json(
      existing
        ? await prisma.emojiReactions.update({
            where: { id: existing.id },
            data: { usersReacted: { push: session.user.id } }
          })
        : await prisma.emojiReactions.create({
            data: {
              id: `${post}-${emojiName}`,
              updateId: post,
              emojiTypeName: emojiName,
              usersReacted: [session.user.id]
            }
          })
    )
  } catch {
    res.status(500).send('')
  }
}
