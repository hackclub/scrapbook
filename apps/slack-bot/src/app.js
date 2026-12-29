import { App, subtype, ExpressReceiver } from "@slack/bolt";
import bodyParser from "body-parser";
import fetch from "node-fetch";
import { t } from "./lib/transcript.js";
import { resetStreaks } from "./lib/resetStreaks.js";
import help from "./commands/help.js";
import setAudio from "./commands/setaudio.js";
import setCSS from "./commands/setcss.js";
import setUsername from "./commands/setusername.js";
import toggleStreaks from "./commands/togglestreaks.js";
import webring from "./commands/webring.js";
import joined from "./events/joined.js";
import userChanged from "./events/userChanged.js";
import create from "./events/create.js";
import deleted from "./events/deleted.js";
import mention from "./events/mention.js";
import updated from "./events/updated.js";
import forget, { isForgetRequest } from "./events/forget.js";
import reactionAdded from "./events/reactionAdded.js";
import reactionRemoved from "./events/reactionRemoved.js";
import { commands } from "./commands/commands.js";
import { startExportWorker } from "./lib/exports.js";
import { startVideoWorker } from "./lib/videos.js";
import metrics from "./metrics.js";

const receiver = new ExpressReceiver({
  signingSecret: process.env.SLACK_SIGNING_SECRET,
});
receiver.router.use(bodyParser.urlencoded({ extended: true }));
receiver.router.use(bodyParser.json());

export const app = new App({
  token: process.env.SLACK_BOT_TOKEN,
  signingSecret: process.env.SLACK_SIGNING_SECRET,
  receiver,
});

export const execute = (actionToExecute) => {
  return async (slackObject, ...props) => {
    if (slackObject.ack) {
      await slackObject.ack();
    }

    const { payload } = slackObject;
    const metricKey =
      payload.type === "message" && payload.subtype
        ? payload.subtype
        : payload.type;
    const isCommandOrMessage = payload.command || payload.message;

    try {
      await actionToExecute(slackObject, ...props);
      if (isCommandOrMessage) metrics.increment(`success.${metricKey}`, 1);
    } catch (e) {
      if (isCommandOrMessage) metrics.increment(`errors.${metricKey}`, 1);
      console.error(`Could not handle ${metricKey}:`, e);
    }
  };
};

process.on("unhandledRejection", (error) =>
  console.error("Unhandled rejection:", error),
);

app.command(`/${commands.scrappy}`, execute(help));

app.command(`/${commands.scrappyHelp}`, execute(help));

app.command(`/${commands.scrappySetAudio}`, execute(setAudio));

app.command(`/${commands.scrappySetCSS}`, execute(setCSS));

app.command(`/${commands.scrappyDisplayStreaks}`, execute(toggleStreaks));

app.command(`/${commands.scrappySetUsername}`, execute(setUsername));

app.command(`/${commands.scrappyToggleStreaks}`, execute(toggleStreaks));

app.command(`/${commands.scrappyWebring}`, execute(webring));

app.event("reaction_added", execute(reactionAdded));

app.event("reaction_removed", execute(reactionRemoved));

app.event("member_joined_channel", execute(joined));

app.event("user_change", execute(userChanged));

app.event("message", execute(create));

const messageChanged = (slackObject, ...props) => {
  if (slackObject.event.message.subtype == "tombstone") {
    return execute(deleted)(slackObject, ...props);
  } else {
    return execute(updated)(slackObject, ...props);
  }
};

app.message(subtype("message_changed"), messageChanged);

app.message(async ({ message, next }) => {
  if (isForgetRequest(message.text)) await next();
}, execute(forget));

app.message("<@U015D6A36AG>", execute(mention));

try {
  receiver.router.get("/", (req, res) => {
    res.send("Hello World from Scrappy");
  });
} catch {
  // console.log("Something went wrong")
}

(async () => {
  await app.start(process.env.PORT || 3001);
  setInterval(resetStreaks, 60 * 60 * 1000);
  startVideoWorker();
  startExportWorker();
  let latestCommitMsg = "misc...";
  await fetch("https://api.github.com/repos/hackclub/scrappy/commits/main")
    .then((r) => r.json())
    .then((d) => (latestCommitMsg = d.commit?.message || ""));
  app.client.chat.postMessage({
    channel: "C0P5NE354",
    text: t("startup.message", { latestCommitMsg }),
    parse: "mrkdwn",
    unfurl_links: false,
    unfurl_media: false,
  });
  // console.log("⚡️ Scrappy is running !");
})();
