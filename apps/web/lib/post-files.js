import { DeleteObjectCommand } from '@aws-sdk/client-s3'
import Mux from '@mux/ts'
import prisma from './prisma'
import s3, { BUCKET } from './s3'
import { UPLOAD_HOST } from './uploads'

const mux = new Mux({
  tokenId: process.env.MUX_TOKEN_ID,
  tokenSecret: process.env.MUX_TOKEN_SECRET
})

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

  await s3.send(
    new DeleteObjectCommand({
      Bucket: BUCKET,
      Key: decodeURIComponent(url.pathname.slice(1))
    })
  )
}

async function deleteVideo(id) {
  if (await prisma.updates.count({ where: { muxAssetIDs: { has: id } } }))
    return
  try {
    await mux.video.assets.delete(id)
  } catch (error) {
    if (error?.status !== 404) throw error
  }
}

// call after the post row is gone. returns how many files could not be deleted
export async function deletePostFiles({ attachments, muxAssetIDs }) {
  const results = await Promise.allSettled([
    ...attachments.map(deleteUpload),
    ...muxAssetIDs.map(deleteVideo)
  ])
  const failed = results.filter(result => result.status === 'rejected')
  for (const { reason } of failed)
    console.error('Could not delete post file:', reason?.name, reason?.message)
  return failed.length
}
