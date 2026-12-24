import prisma from "../lib/prisma.js";

export default async ({ event }) => {
  const { id, profile, tz, tz_offset } = event.user;
  if (!profile.fields) return;
  await prisma.accounts.updateMany({
    where: { slackID: id },
    data: {
      timezoneOffset: tz_offset,
      timezone: tz?.replaceAll("\\", ""),
      avatar: profile.image_192,
      website: profile.fields["Xf5LNGS86L"]?.value || undefined,
      github: profile.fields["Xf0DMHFDQA"]?.value || undefined,
    },
  });
};
