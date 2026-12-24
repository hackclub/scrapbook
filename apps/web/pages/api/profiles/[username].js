import { getProfile } from '../users/[username]'

export default async (req, res) => {
  const { username } = req.query
  if (!username) {
    return res.status(400).json({ status: 400, error: 'Must provide username' })
  }
  const u = username.replace(/[.'”’]$/, '')
  const profile = (await getProfile(u)) || (await getProfile(u.toLowerCase()))
  if (!profile?.slackID) {
    return res.status(404).json({ status: 404, error: 'Cannot locate user' })
  }
  res.setHeader(
    'Cache-Control',
    'public, s-maxage=3600, stale-while-revalidate=86400'
  )
  res.json(profile)
}
