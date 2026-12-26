import { uploadFile } from "./s3.js";
import Mux from "@mux/ts";
import { v4 as uuidv4 } from "uuid";
import fetch from "node-fetch";
import convert from "heic-convert";

const mux = new Mux({
  tokenId: process.env.MUX_TOKEN_ID,
  tokenSecret: process.env.MUX_TOKEN_SECRET,
});

const CONTENT_TYPES = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  webp: "image/webp",
  heic: "image/heic",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  aiff: "audio/aiff",
  m4a: "audio/mp4",
  mp4: "video/mp4",
  mov: "video/quicktime",
  webm: "video/webm",
};

const isFileType = (types, fileName) =>
  types.some((el) => fileName.toLowerCase().endsWith(el));

// Remote files (files.remote.add) let anyone put an arbitrary URL in url_private,
// so only ever send the bot token to Slack's own hosts.
export const isSlackFileUrl = (url) => {
  try {
    const { protocol, hostname, port, username, password } = new URL(url);
    const host = hostname.toLowerCase();
    return (
      protocol === "https:" &&
      !port &&
      !username &&
      !password &&
      (host === "slack.com" || host.endsWith(".slack.com"))
    );
  } catch {
    return false;
  }
};

export const getPublicFileUrl = async (urlPrivate) => {
  if (!isSlackFileUrl(urlPrivate)) return null;
  let fileName = urlPrivate.split("/").pop();
  const isImage = isFileType(
    ["jpg", "jpeg", "png", "gif", "webp", "heic"],
    fileName,
  );
  const isAudio = isFileType(["mp3", "wav", "aiff", "m4a"], fileName);
  const isVideo = isFileType(["mp4", "mov", "webm"], fileName);

  if (!isImage && !isAudio && !isVideo) return null;
  const file = await fetch(urlPrivate, {
    redirect: "manual",
    headers: {
      Authorization: `Bearer ${process.env.SLACK_BOT_TOKEN}`,
    },
  });
  let contentType = file.headers.get("content-type")?.split(";")[0] ?? "";
  // slack sends most videos without their real type
  if (contentType === "binary/octet-stream")
    contentType = CONTENT_TYPES[fileName.split(".").pop().toLowerCase()];
  // slack answers with a redirect or an html page when the token can't read the file
  if (!file.ok || !/^(image\/(?!svg)|audio\/|video\/)/.test(contentType)) {
    file.body?.destroy?.();
    return null;
  }

  let body = file.body;
  if (contentType === "image/heic") {
    body = Buffer.from(
      await convert({
        buffer: Buffer.from(await file.arrayBuffer()),
        format: "JPEG",
      }),
    );
    fileName = `${uuidv4()}.jpeg`;
    contentType = "image/jpeg";
  }

  const url = await uploadFile(`${uuidv4()}-${fileName}`, body, contentType);
  if (!isVideo) return { url, muxId: null, muxPlaybackId: null };

  const asset = await mux.video.assets.create({
    inputs: [{ url }],
    playback_policies: ["public"],
  });
  return { url, muxId: asset.id, muxPlaybackId: asset.playback_ids[0].id };
};
