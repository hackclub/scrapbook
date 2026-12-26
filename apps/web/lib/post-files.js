import { DeleteObjectCommand } from '@aws-sdk/client-s3'
import prisma from './prisma'
import s3, { BUCKET } from './s3'
import { UPLOAD_HOST } from './uploads'

async function deleteUpload(attachment) {
  if (!URL.canParse(attachment)) return
  const url = new URL(attachment)
  if (url.hostname !== UPLOAD_HOST) return

  // old posts can point at files that belong to someone else
  const [posts, avatars] = await Promise.all([
    prisma.updates.count({ where: { attachments: { has: attachment } } }),
    prisma.accounts.count({ where: { avatar: attachment } })
  ])
  if (posts || avatars) return

  const key = decodeURIComponent(url.pathname.slice(1))
  const keys = key.startsWith('videos/')
    ? [key, key.replace(/\.mp4$/, '.jpg')]
    : [key]
  for (const Key of keys)
    await s3.send(new DeleteObjectCommand({ Bucket: BUCKET, Key }))
}

// call after the post row is gone. returns how many files could not be deleted
export async function deletePostFiles({ attachments }) {
  const results = await Promise.allSettled(attachments.map(deleteUpload))
  const failed = results.filter(result => result.status === 'rejected')
  for (const { reason } of failed)
    console.error('Could not delete post file:', reason?.name, reason?.message)
  return failed.length
}
