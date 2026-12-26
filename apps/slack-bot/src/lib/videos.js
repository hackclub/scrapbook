import { execFile } from "node:child_process";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { constants, setPriority } from "node:os";
import { join } from "node:path";
import { pipeline } from "node:stream/promises";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import prisma, { must } from "./prisma.js";
import s3, { BUCKET, PUBLIC_URL, uploadFile } from "./s3.js";
import { deleteStoredFiles } from "./stored-files.js";

const CHECK_EVERY = 10 * 1000;
const MAX_AGE = 7 * 24 * 60 * 60 * 1000;
const MAX_ATTEMPTS = 3;
const HDR = ["smpte2084", "arib-std-b67"];

// uploads can be a playlist in disguise, which ffmpeg would follow to local files and urls
const SAFE_INPUT = [
  "-protocol_whitelist",
  "file",
  "-format_whitelist",
  "mov,matroska",
];

const run = (command, args, timeout) =>
  new Promise((resolve, reject) => {
    const child = execFile(
      command,
      ["-v", "error", ...args],
      { timeout, killSignal: "SIGKILL", env: { PATH: process.env.PATH } },
      (error, stdout, stderr) =>
        error
          ? reject(new Error(stderr.trim().slice(-300) || error.message))
          : resolve(stdout),
    );
    try {
      setPriority(child.pid, constants.priority.PRIORITY_LOW);
    } catch {}
  });

const probe = async (file) => {
  const { streams, format } = JSON.parse(
    await run(
      "ffprobe",
      [...SAFE_INPUT, "-show_streams", "-show_format", "-of", "json", file],
      30 * 1000,
    ),
  );
  return {
    video: streams.find(
      (stream) =>
        stream.codec_type === "video" && !stream.disposition?.attached_pic,
    ),
    duration: Number(format.duration) || 0,
  };
};

export const convertVideo = async (input, output, poster) => {
  const { video } = await probe(input);
  if (!video) throw new Error("No video in this file");

  const filters = [
    "scale=w='if(gt(iw,ih),min(1920,iw),min(1080,iw))':h='if(gt(iw,ih),min(1080,ih),min(1920,ih))':force_original_aspect_ratio=decrease:force_divisible_by=2",
    ...(HDR.includes(video.color_transfer)
      ? [
          "zscale=t=linear:npl=100",
          "format=gbrpf32le",
          "zscale=p=bt709",
          "tonemap=hable:desat=0",
          "zscale=t=bt709:m=bt709:r=tv",
        ]
      : []),
    "format=yuv420p",
  ];

  await run(
    "ffmpeg",
    [
      "-y",
      "-threads",
      "2",
      ...SAFE_INPUT,
      "-i",
      input,
      "-map",
      `0:${video.index}`,
      "-map",
      "0:a:0?",
      "-map_metadata",
      "-1",
      "-vf",
      filters.join(","),
      "-fpsmax",
      "60",
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-crf",
      "23",
      "-maxrate",
      "6M",
      "-bufsize",
      "12M",
      "-threads",
      "2",
      "-c:a",
      "aac",
      "-b:a",
      "128k",
      "-ac",
      "2",
      "-movflags",
      "+faststart",
      "-f",
      "mp4",
      output,
    ],
    30 * 60 * 1000,
  );

  const { duration } = await probe(output);
  await run(
    "ffmpeg",
    [
      "-y",
      "-ss",
      String(Math.min(1, duration / 3)),
      "-i",
      output,
      "-frames:v",
      "1",
      "-vf",
      "scale='min(960,iw)':-2",
      "-q:v",
      "4",
      poster,
    ],
    60 * 1000,
  );
};

export const isUnprocessed = (url) =>
  url.startsWith(PUBLIC_URL) &&
  !url.startsWith(`${PUBLIC_URL}videos/`) &&
  /\.(mp4|mov|webm)$/i.test(url);

export const processVideo = async (url) => {
  const key = decodeURIComponent(new URL(url).pathname.slice(1));
  const name = `videos/${key.replace(/\.\w+$/, "")}`;
  // on orchard /tmp is kept in memory, a big upload there kills the bot
  const folder = await mkdtemp(join(process.cwd(), ".video-"));
  const [input, output, poster] = ["input", "output.mp4", "poster.jpg"].map(
    (file) => join(folder, file),
  );
  try {
    const { Body } = await s3.send(
      new GetObjectCommand({ Bucket: BUCKET, Key: key }),
    );
    await pipeline(Body, createWriteStream(input));
    await convertVideo(input, output, poster);
    await uploadFile(`${name}.jpg`, createReadStream(poster), "image/jpeg");
    const converted = await uploadFile(
      `${name}.mp4`,
      createReadStream(output),
      "video/mp4",
    );
    must(
      await prisma.$executeRaw`UPDATE "Updates" SET "attachments" = array_replace("attachments", ${url}, ${converted}) WHERE ${url} = ANY("attachments")`,
    );
    // also removes the new file if the post was deleted in the meantime
    await deleteStoredFiles([url, converted]);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
};

const attempts = new Map();

const processNewVideos = async () => {
  const posts = must(
    await prisma.updates.findMany({
      where: { postTime: { gte: new Date(Date.now() - MAX_AGE) } },
      select: { attachments: true },
      orderBy: { postTime: "asc" },
    }),
  );
  const urls = new Set(
    posts.flatMap((post) => post.attachments).filter(isUnprocessed),
  );
  for (const url of urls) {
    const attempt = (attempts.get(url) ?? 0) + 1;
    if (attempt > MAX_ATTEMPTS) continue;
    attempts.set(url, attempt);
    try {
      await processVideo(url);
      attempts.delete(url);
    } catch (error) {
      console.error("Could not process video:", url, error?.message);
    }
  }
};

export const startVideoWorker = async () => {
  try {
    await processNewVideos();
  } catch (error) {
    console.error("Could not check for new videos:", error?.message);
  }
  setTimeout(startVideoWorker, CHECK_EVERY);
};
