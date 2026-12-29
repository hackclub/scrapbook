import { DeleteObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";
import { Upload } from "@aws-sdk/lib-storage";
import { makeZip } from "client-zip";
import prisma, { must } from "./prisma.js";
import { publicFetch } from "./public-fetch.js";
import { hideEmailMentions } from "./public-username.js";
import s3, { BUCKET, EXPORT_BUCKET, PUBLIC_URL } from "./s3.js";

const CHECK_EVERY = 10 * 1000;
const HEARTBEAT_EVERY = 60 * 1000;
const STALE_AFTER = 5 * 60 * 1000;
const KEEP_FOR = 7 * 24 * 60 * 60 * 1000;
const MAX_ATTEMPTS = 3;
const MAX_EXTERNAL_BYTES = 50 * 1024 * 1024;

const PROFILE_FIELDS = {
  id: true,
  name: true,
  username: true,
  email: true,
  slackID: true,
  identityId: true,
  verificationStatus: true,
  pronouns: true,
  website: true,
  github: true,
  avatar: true,
  image: true,
  cssURL: true,
  customAudioURL: true,
  customDomain: true,
  webhookURL: true,
  webring: true,
  streakCount: true,
  maxStreaks: true,
  displayStreak: true,
  streaksToggledOff: true,
  timezone: true,
  timezoneOffset: true,
  createdAt: true,
  updatedAt: true,
};

const exportKey = (accountId) => `${accountId}.zip`;

export const deleteExportFile = (accountId) =>
  s3.send(
    new DeleteObjectCommand({
      Bucket: EXPORT_BUCKET,
      Key: exportKey(accountId),
    }),
  );

// null when the file is gone, any other storage error fails the export so it is retried
const openFile = async (url) => {
  if (!url.startsWith(PUBLIC_URL))
    try {
      return (await publicFetch(url, MAX_EXTERNAL_BYTES)).body;
    } catch {
      return null;
    }
  try {
    const { Body } = await s3.send(
      new GetObjectCommand({
        Bucket: BUCKET,
        Key: decodeURIComponent(new URL(url).pathname.slice(1)),
      }),
    );
    return Body;
  } catch (error) {
    if (["NoSuchKey", "URIError"].includes(error?.name)) return null;
    throw error;
  }
};

const extension = (url) =>
  URL.canParse(url)
    ? (new URL(url).pathname.match(/\.\w{1,5}$/)?.[0].toLowerCase() ?? "")
    : "";

export async function* exportFiles(profile, posts) {
  const saved = async function* (url, name) {
    const input = url && (await openFile(url));
    if (!input) return null;
    const file = `${name}${extension(url)}`;
    yield { name: file, input };
    return file;
  };

  const avatarFile = yield* saved(profile.avatar, "avatar");
  const audioFile = yield* saved(profile.customAudioURL, "audio");

  const exportedPosts = [];
  for (const { attachments, emojiReactions, ...post } of posts) {
    const files = [];
    for (const [index, url] of attachments.entries())
      files.push({
        url,
        file: yield* saved(url, `attachments/${post.id}-${index + 1}`),
      });
    exportedPosts.push({
      ...post,
      text: post.text && hideEmailMentions(post.text),
      attachments: files,
      reactions: emojiReactions.map(({ emojiTypeName, usersReacted }) => ({
        emoji: emojiTypeName,
        count: usersReacted.length,
      })),
    });
  }

  yield {
    name: "export.json",
    input: JSON.stringify(
      {
        exportedAt: new Date(),
        profile: { ...profile, avatarFile, audioFile },
        posts: exportedPosts,
      },
      null,
      2,
    ),
  };
}

const buildExport = async (accountId) => {
  const profile = must(
    await prisma.accounts.findUnique({
      where: { id: accountId },
      select: PROFILE_FIELDS,
    }),
  );
  if (!profile) return;
  const posts = must(
    await prisma.updates.findMany({
      where: {
        OR: [
          { accountsID: accountId },
          ...(profile.slackID ? [{ accountsSlackID: profile.slackID }] : []),
        ],
      },
      orderBy: { postTime: "asc" },
      select: {
        id: true,
        postTime: true,
        text: true,
        channel: true,
        messageTimestamp: true,
        attachments: true,
        emojiReactions: { select: { emojiTypeName: true, usersReacted: true } },
      },
    }),
  );

  await new Upload({
    client: s3,
    params: {
      Bucket: EXPORT_BUCKET,
      Key: exportKey(accountId),
      Body: makeZip(exportFiles(profile, posts)),
      ContentType: "application/zip",
    },
  }).done();

  const finished = must(
    await prisma.profileExport.updateMany({
      where: { accountId, status: "running" },
      data: { status: "ready", expiresAt: new Date(Date.now() + KEEP_FOR) },
    }),
  );
  // the account was deleted in the meantime
  if (!finished.count) await deleteExportFile(accountId);
};

const claimExport = async () => {
  const job = await prisma.profileExport.findFirst({
    where: {
      OR: [
        { status: "pending" },
        {
          status: "running",
          updatedAt: { lt: new Date(Date.now() - STALE_AFTER) },
        },
      ],
    },
    orderBy: { requestedAt: "asc" },
  });
  if (!job) return null;
  const failed = job.attempts >= MAX_ATTEMPTS;
  const claimed = must(
    await prisma.profileExport.updateMany({
      where: { accountId: job.accountId, updatedAt: job.updatedAt },
      data: failed
        ? { status: "failed" }
        : { status: "running", attempts: { increment: 1 } },
    }),
  );
  return claimed.count && !failed ? job.accountId : null;
};

const deleteExpiredExports = async () => {
  const where = { status: "ready", expiresAt: { lt: new Date() } };
  const expired = must(await prisma.profileExport.findMany({ where }));
  for (const { accountId } of expired) {
    await deleteExportFile(accountId);
    must(
      await prisma.profileExport.deleteMany({ where: { ...where, accountId } }),
    );
  }
};

export const processExports = async () => {
  await deleteExpiredExports();
  const accountId = await claimExport();
  if (!accountId) return;
  const heartbeat = setInterval(
    () =>
      prisma.profileExport.updateMany({
        where: { accountId, status: "running" },
        data: { updatedAt: new Date() },
      }),
    HEARTBEAT_EVERY,
  );
  try {
    await buildExport(accountId);
  } finally {
    clearInterval(heartbeat);
  }
};

export const startExportWorker = async () => {
  try {
    await processExports();
  } catch (error) {
    console.error("Could not process exports:", error?.message);
  }
  setTimeout(startExportWorker, CHECK_EVERY);
};
