import prisma, { must } from "./prisma.js";
import { app } from "../app.js";
import { sample } from "./utils.js";
import { deleteStoredFiles } from "./stored-files.js";
import { deleteExportFile } from "./exports.js";
import { hasEmail, publicUsername } from "./public-username.js";

export const getUserRecord = async (userId) => {
  let user;
  try {
    user = await app.client.users.profile.get({ user: userId });
  } catch {
    // console.log(userId)
    // console.error(e)
    return;
  }
  if (user.profile === undefined) return;
  let record = await prisma.accounts.findUnique({
    where: {
      slackID: userId,
    },
  });
  if (record === null) {
    let profile = await app.client.users.info({ user: userId });
    let username =
      user.profile.display_name !== ""
        ? user.profile.display_name.replace(/\s/g, "")
        : user.profile.real_name.replace(/\s/g, "");
    if (hasEmail(username)) username = userId;
    let tzOffset = profile.user.tz_offset;
    let tz = profile.user.tz.replaceAll("\\", "");
    let checkIfExists = await prisma.accounts.findFirst({
      where: { username: username },
    });
    record = await prisma.accounts.create({
      data: {
        slackID: userId,
        username: `${username}${checkIfExists != null ? `-${userId}` : ""}`,
        streakCount: 0,
        email: user.profile.email,
        website: user.profile.fields?.["Xf5LNGS86L"]?.value || null,
        github: user.profile.fields?.["Xf0DMHFDQA"]?.value || null,
        newMember: true,
        avatar: user.profile.image_192,
        timezoneOffset: tzOffset,
        timezone: tz,
      },
    });
    if (!user.profile.is_custom_image) {
      const animalImages = [
        "https://i.imgur.com/njP1JWx.jpg",
        "https://i.imgur.com/NdOZWDB.jpg",
        "https://i.imgur.com/l8dV3DJ.jpg",
        "https://i.imgur.com/Ej6Ovlq.jpg",
        "https://i.imgur.com/VG29lvI.jpg",
        "https://i.imgur.com/tDusvvD.jpg",
        "https://i.imgur.com/63H1hQM.jpg",
        "https://i.imgur.com/xGtLTa3.png",
      ];
      const animalImage = sample(animalImages);
      await prisma.accounts.update({
        where: { slackID: userId },
        data: { avatar: animalImage },
      });
    }
  } else {
    // update the user email if they don't have one on their account
    if (!record.email) {
      await prisma.accounts.update({
        where: {
          slackID: userId,
        },
        data: {
          email: user.profile.email,
        },
      });
    }
  }

  return { ...record, username: publicUsername(record), slack: user };
};

// banned people can't be forgotten, that would clear the ban
export const forgetUser = async (slackID) => {
  const { account, posts, hadExport } = await prisma.$transaction(
    async (tx) => {
      const account = must(
        await tx.accounts.findUnique({
          where: { slackID },
          select: { id: true, avatar: true, bannedAt: true },
        }),
      );
      if (account?.bannedAt) return { account };
      const where = {
        OR: [
          { accountsSlackID: slackID },
          ...(account ? [{ accountsID: account.id }] : []),
        ],
      };
      const posts = must(
        await tx.updates.findMany({
          where,
          select: { attachments: true },
        }),
      );
      must(await tx.emojiReactions.deleteMany({ where: { update: where } }));
      must(await tx.updates.deleteMany({ where }));
      const hadExport =
        account &&
        must(
          await tx.profileExport.count({ where: { accountId: account.id } }),
        );
      must(await tx.accounts.deleteMany({ where: { slackID } }));
      return { account, posts, hadExport };
    },
  );
  if (account?.bannedAt) return "banned";

  let failed = await deleteStoredFiles([
    account?.avatar,
    ...posts.flatMap((post) => post.attachments),
  ]);
  if (hadExport)
    try {
      await deleteExportFile(account.id);
    } catch (error) {
      failed++;
      console.error("Could not delete export:", error?.message);
    }
  return failed ? "partial" : "done";
};

export const canDisplayStreaks = async (userId) => {
  let record = await getUserRecord(userId);
  return record.displayStreak;
};
