import { requireServerAuthSession } from '../../../../../lib/auth-session'
import prisma from '../../../../../lib/prisma'
import { profileInput } from '../../../../../lib/profile-input'

export default async (req, res) => {
  const session = await requireServerAuthSession(req, res)
  if (!session) return

  const id = req.query.id
  if (
    typeof id !== 'string' ||
    !session.user.ClubMember.some(
      member => member.clubId === id && member.admin
    )
  ) {
    return res.status(403).json({ error: true, message: 'Forbidden' })
  }
  try {
    req.body = profileInput(req.body)
  } catch {
    return res.status(400).json({
      error: true,
      message: 'Invalid club URL or field. CSS must use a raw GitHub HTTPS URL.'
    })
  }

  try {
    const club = await prisma.club.update({
      where: {
        id
      },
      data: {
        // Explicitly exclude IDs and nested membership/update writes.
        name: req.body.name,
        location: req.body.location,
        banner: req.body.banner,
        logo: req.body.logo,
        github: req.body.github,
        cssURL: req.body.cssURL,
        description: req.body.description,
        website:
          req.body?.website != '' && req.body?.website
            ? new URL(req.body.website).href.replace('http://', 'https://')
            : null
      }
    })

    res.json({ club })
  } catch {
    // console.error(e)
    res.status(500).json({ error: true })
  }
}
