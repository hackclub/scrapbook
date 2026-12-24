import { getCachetImage } from '../../../../lib/cachet'

const MAX_AGE = { 200: 86400, 202: 60, 404: 3600 }

export default async (req, res) => {
  const { type, file } = req.query
  const { status, url } = await getCachetImage(type, file.replace(/\.png$/, ''))
  res.setHeader(
    'Cache-Control',
    MAX_AGE[status] ? `public, max-age=${MAX_AGE[status]}` : 'no-store'
  )
  if (url) return res.redirect(302, url)
  res
    .status(status === 404 ? 404 : 502)
    .json({ error: true, message: 'Image not found' })
}
