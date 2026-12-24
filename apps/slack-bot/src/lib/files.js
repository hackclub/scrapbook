import { uploadFile } from "./s3.js";
import Mux from "@mux/ts";
import { app } from "../app.js";
import { postEphemeral } from "./slack.js";
import { t } from "./transcript.js";
import { timeout } from "./utils.js";
import { v4 as uuidv4 } from "uuid";
import fetch from "node-fetch";
import convert from "heic-convert";
import stream from "node:stream";

const mux = new Mux({
  tokenId: process.env.MUX_TOKEN_ID,
  tokenSecret: process.env.MUX_TOKEN_SECRET,
});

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

export const getPublicFileUrl = async (urlPrivate, channel, user) => {
  if (!isSlackFileUrl(urlPrivate)) return null;
  let fileName = urlPrivate.split("/").pop();
  const fileId = urlPrivate.split("-")[2].split("/")[0];
  const isImage = isFileType(
    ["jpg", "jpeg", "png", "gif", "webp", "heic"],
    fileName,
  );
  const isAudio = isFileType(["mp3", "wav", "aiff", "m4a"], fileName);
  const isVideo = isFileType(["mp4", "mov", "webm"], fileName);

  if (!(isImage || isAudio | isVideo)) return null;
  const file = await fetch(urlPrivate, {
    redirect: "error",
    headers: {
      Authorization: `Bearer ${process.env.SLACK_BOT_TOKEN}`,
    },
  });
  let blob = await file.blob();
  // slack answers with an html page when the token can't read the file
  if (blob.size !== 19 && !/^(image\/(?!svg)|audio\/|video\/)/.test(blob.type))
    return null;
  let mediaStream = blob.stream();
  let contentType = blob.type;
  if (blob.type === "image/heic") {
    const blobArrayBuffer = Buffer.from(await blob.arrayBuffer());
    // convert the image buffer into a jpeg image
    const outBuffer = await convert({
      buffer: blobArrayBuffer,
      format: "JPEG",
    });

    // create a readable stream for upload
    mediaStream = stream.Readable.from(outBuffer);

    fileName = `${uuidv4()}.jpeg`;
    contentType = "image/jpeg";
  }
  if (blob.size === 19) {
    const publicFile = app.client.files.sharedPublicURL({
      token: process.env.SLACK_USER_TOKEN,
      file: fileId,
    });
    const pubSecret = publicFile.file.permalink_public.split("-").pop();
    const directUrl = `https://files.slack.com/files-pri/T09V59WQY1E-${fileId}/${fileName}?pub_secret=${pubSecret}`;
    if (isVideo) {
      postEphemeral(channel, t("messages.errors.bigvideo"), user);
      await timeout(30000);
      const asset = await mux.video.assets.create({
        inputs: [{ url: directUrl }],
        playback_policies: ["public"],
      });
      return {
        url: "https://i.imgur.com/UkXMexG.mp4",
        muxId: asset.id,
        muxPlaybackId: asset.playback_ids[0].id,
      };
    } else {
      await postEphemeral(channel, t("messages.errors.imagefail"));
      return { url: directUrl };
    }
  }
  if (isVideo) {
    const form = new FormData();
    form.append("file", blob, fileName);
    const uploadedUrl = await fetch("https://bucky.hackclub.com", {
      method: "POST",
      body: form,
    }).then((r) => r.text());
    const asset = await mux.video.assets.create({
      inputs: [{ url: uploadedUrl }],
      playback_policies: ["public"],
    });
    return {
      url: uploadedUrl,
      muxId: asset.id,
      muxPlaybackId: asset.playback_ids[0].id,
    };
  }

  const url = await uploadFile(
    `${uuidv4()}-${fileName}`,
    mediaStream,
    contentType,
  );

  return {
    url,
    muxId: null,
    muxPlaybackId: null,
  };
};
