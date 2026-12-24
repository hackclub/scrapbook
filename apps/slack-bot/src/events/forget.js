import { postEphemeral, react } from "../lib/slack.js";
import { forgetUser } from "../lib/users.js";
import { t } from "../lib/transcript.js";

export const isForgetRequest = (text) =>
  /^\s*forget scrapbook\s*$/i.test(text ?? "");

export default async ({ event }) => {
  const { user, channel, ts, subtype } = event;
  if (channel != process.env.CHANNEL || subtype || !user) return;
  await react("add", channel, ts, "beachball");
  let result = "failed";
  try {
    result = await forgetUser(user);
  } catch (error) {
    console.error("Could not forget user:", error);
  }
  await react("remove", channel, ts, "beachball");
  await postEphemeral(channel, t(`messages.forget.${result}`), user);
};
