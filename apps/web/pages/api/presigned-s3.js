import { randomUUID } from 'crypto'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { PutObjectCommand } from '@aws-sdk/client-s3'
import { requireVerifiedWebUser } from '../../lib/auth-session'
import s3, { BUCKET } from '../../lib/s3'
import { UPLOAD_HOST } from '../../lib/uploads'

const MAX_UPLOAD_BYTES = 500 * 1024 * 1024

export default async function handleGetSignedUrl(req, res) {
  const session = await requireVerifiedWebUser(req, res)
  if (!session) return

  const { filename, filetype } = req.query
  const size = Number(req.query.size)
  if (
    typeof filename !== 'string' ||
    !filename ||
    filename.length > 200 ||
    typeof filetype !== 'string' ||
    !/^(image\/(png|jpeg|gif|webp|avif|heic)|video\/(mp4|quicktime|webm)|audio\/(mpeg|mp3|wav|x-wav|aiff|mp4|webm|ogg))$/.test(
      filetype
    ) ||
    !Number.isInteger(size) ||
    size < 1
  ) {
    return res
      .status(400)
      .json({ error: true, message: 'Invalid media upload' })
  }

  if (size > MAX_UPLOAD_BYTES)
    return res
      .status(413)
      .json({ error: true, message: 'Files can be at most 500 MB' })

  const key = `web/${session.user.id}/${randomUUID()}-${filename.replace(/[^a-zA-Z0-9._-]/g, '_')}`
  const command = new PutObjectCommand({
    Bucket: BUCKET,
    Key: key,
    ContentType: filetype,
    ContentLength: size
  })

  // the sdk leaves content-type unsigned by default, which lets anyone upload html
  const signedUrl = await getSignedUrl(s3, command, {
    expiresIn: 3600,
    signableHeaders: new Set(['host', 'content-type', 'content-length'])
  })

  return res.send({ signedUrl, url: `https://${UPLOAD_HOST}/${key}` })
}
