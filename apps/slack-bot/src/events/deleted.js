import { postEphemeral, react } from "../lib/slack.js";
import { getUserRecord } from "../lib/users.js";
import { deleteUpdate, updateExistsTS } from "../lib/updates.js";
import { shouldUpdateStreak } from "../lib/streaks.js";
import { app } from "../app.js";
import prisma from "../lib/prisma.js";
import metrics from "../metrics.js";

const deleteThreadedMessages = async (ts, channel, user, botUser) => {
  try {
    let result = await app.client.conversations.replies({ channel, ts });
    await Promise.all(
      result.messages
        .filter((msg) => msg.user === botUser && msg.ts !== msg.thread_ts)
        .map((msg) => app.client.chat.delete({ channel, ts: msg.ts })),
    );
    const userRecord = await getUserRecord(user);
    const shouldUpdate = await shouldUpdateStreak(user, false);
    if (shouldUpdate) {
      const updatedStreakCount = userRecord.streakCount - 1;
      if (updatedStreakCount >= 0) {
        await prisma.accounts.update({
          where: { slackID: userRecord.slackID },
          data: { streakCount: updatedStreakCount },
        });
      }
    }
    await postEphemeral(
      channel,
      `Your scrapbook update has been deleted :boom:`,
      user,
    );
  } catch {
    // console.log(e);
  }
};

export default async ({ event, context }) => {
  try {
    const { channel, previous_message, deleted_ts } = event;
    const ts = deleted_ts || previous_message?.thread_ts;
    const hasScrap = await updateExistsTS(ts);
    if (ts && hasScrap) {
      await react("remove", channel, ts, "beachball");
      await react("add", channel, ts, "boom");
      await Promise.all([
        react("add", channel, ts, "beachball"),
        deleteUpdate(ts),
        deleteThreadedMessages(
          ts,
          channel,
          previous_message.user,
          context.botUserId,
        ),
      ]);
    }
    // metrics.increment("success.delete_msg", 1);
  } catch {
    metrics.increment("errors.delete_msg", 1);
    // console.log(e);
  }
};
