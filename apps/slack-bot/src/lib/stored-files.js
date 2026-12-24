import { DeleteObjectCommand } from "@aws-sdk/client-s3";
import Mux from "@mux/ts";
import prisma, { must } from "./prisma.js";
import s3, { BUCKET, PUBLIC_URL } from "./s3.js";

const mux = new Mux({
  tokenId: process.env.MUX_TOKEN_ID,
  tokenSecret: process.env.MUX_TOKEN_SECRET,
});

// old posts can point at files that belong to someone else
const deleteFile = async (url) => {
  if (!url?.startsWith(PUBLIC_URL)) return;
  if (
    must(
      await prisma.updates.count({ where: { attachments: { has: url } } }),
    ) ||
    must(await prisma.accounts.count({ where: { avatar: url } }))
  )
    return;
  await s3.send(
    new DeleteObjectCommand({
      Bucket: BUCKET,
      Key: decodeURIComponent(new URL(url).pathname.slice(1)),
    }),
  );
};

const deleteVideo = async (id) => {
  if (must(await prisma.updates.count({ where: { muxAssetIDs: { has: id } } })))
    return;
  try {
    await mux.video.assets.delete(id);
  } catch (error) {
    if (error?.status !== 404) throw error;
  }
};

// call after the rows are gone. returns how many files could not be deleted
export const deleteStoredFiles = async (urls, videos) => {
  let failed = 0;
  for (const [remove, ids] of [
    [deleteFile, urls],
    [deleteVideo, videos],
  ])
    for (const id of new Set(ids))
      try {
        await remove(id);
      } catch (error) {
        failed++;
        console.error("Could not delete file:", id, error?.message);
      }
  return failed;
};
