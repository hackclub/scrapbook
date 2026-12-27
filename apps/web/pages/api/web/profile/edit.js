import { requireServerAuthSession } from '../../../../lib/auth-session'
import prisma from '../../../../lib/prisma'
import { profileInput } from '../../../../lib/profile-input'
import { hasEmail } from '../../../../lib/public-username'

export default async (req, res) => {
  const session = await requireServerAuthSession(req, res)
  if (!session) return
  try {
    req.body = profileInput(req.body)
    if (typeof req.body.username !== 'string' || !req.body.username.trim())
      throw new Error('Missing username')
  } catch {
    return res.status(400).json({
      error: true,
      message:
        'Invalid profile URL or field. CSS must use a raw GitHub HTTPS URL.'
    })
  }
  if (hasEmail(req.body.username))
    return res.status(400).json({
      error: true,
      message: "Your username is public, so it can't be an email address."
    })

  try {
    const account = await prisma.accounts.update({
      where: {
        id: session.user.id
      },
      data: {
        username: req.body.username,
        // Login email and verification are owned by the identity provider.
        pronouns: req.body.pronouns,
        cssURL: req.body.cssURL || null,
        website: req.body.website || null,
        github: req.body.github || null,
        avatar: req.body.avatar || null
      }
    })

    return res.json(account)
  } catch (e) {
    // console.error(e)
    if (
      e
        .toString()
        .includes('Unique constraint failed on the fields: (`username`)')
    ) {
      return res.status(401).json({
        error: true,
        message: 'Sorry! That username is taken.'
      })
    }
    return res.status(500).json({ error: true })
  }
}
