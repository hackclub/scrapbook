import { getNow } from "./utils.js";
import { setStatus } from "./profiles.js";
import prisma from "./prisma.js";
import { app } from "../app.js";
import metrics from "../metrics.js";

const NOTIFY_WINDOW_MS = 3 * 24 * 60 * 60 * 1000;

const resetStreak = async (user) => {
  const latest = await prisma.updates.findFirst({
    where: { accountsSlackID: user.slackID },
    orderBy: { postTime: "desc" },
  });
  if (!latest?.postTime) return;

  const now = new Date(getNow(user.timezone));
  now.setHours(now.getHours() - 4);
  const yesterday = new Date(getNow(user.timezone));
  yesterday.setDate(now.getDate() - 1);
  yesterday.setHours(0, 0);
  if (latest.postTime > yesterday) return;

  const reset = await prisma.accounts.updateMany({
    where: { id: user.id, streakCount: { gt: 0 } },
    data: { streakCount: 0 },
  });
  // stay quiet about streaks that ended while the bot was offline
  const recent = Date.now() - latest.postTime.getTime() < NOTIFY_WINDOW_MS;
  if (!reset?.count || !user.displayStreak || !recent) return;

  await setStatus(user.slackID, "", "");
  await app.client.chat.postMessage({
    channel: user.slackID,
    text: `<@${user.slackID}> It's been more than 24 hours since you last posted a Scrapbook update, so I've reset your streak. No worries, though: post something else to start another streak! And the rest of your updates are still available at https://scrapbook.hackclub.com/${user.username} :)`,
  });
};

export const resetStreaks = async () => {
  const users = await prisma.accounts.findMany({
    where: { streakCount: { gt: 0 }, slackID: { not: null } },
  });
  for (const user of users ?? []) {
    try {
      await resetStreak(user);
    } catch {
      metrics.increment("errors.streak_reset", 1);
    }
  }
};
