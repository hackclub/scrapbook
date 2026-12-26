import { DeleteObjectCommand } from "@aws-sdk/client-s3";
import prisma, { must } from "./prisma.js";
import s3, { BUCKET, PUBLIC_URL } from "./s3.js";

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
  const key = decodeURIComponent(new URL(url).pathname.slice(1));
  const keys = key.startsWith("videos/")
    ? [key, key.replace(/\.mp4$/, ".jpg")]
    : [key];
  for (const Key of keys)
    await s3.send(new DeleteObjectCommand({ Bucket: BUCKET, Key }));
};

// call after the rows are gone. returns how many files could not be deleted
export const deleteStoredFiles = async (urls) => {
  let failed = 0;
  for (const url of new Set(urls))
    try {
      await deleteFile(url);
    } catch (error) {
      failed++;
      console.error("Could not delete file:", url, error?.message);
    }
  return failed;
};
