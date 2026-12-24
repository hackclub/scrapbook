import { isAvatarUrl } from '../../../../lib/avatar'
import { getProfile } from './index'

export default async (req, res) => {
  const profile = await getProfile(req.query.username)
  if (!isAvatarUrl(profile?.avatar))
    return res.status(404).json({ status: 404, error: 'Cannot locate user' })
  res.setHeader(
    'Cache-Control',
    'public, s-maxage=86400, stale-while-revalidate=604800'
  )
  res.redirect(profile.avatar)
}
