const isEmail = (word) =>
  word
    .split("@")
    .some(
      (part, i, parts) =>
        i > 0 && parts[i - 1] !== "" && part.slice(1, -1).includes("."),
    );

export const hasEmail = (value) =>
  typeof value === "string" && value.split(/\s/).some(isEmail);

export const publicUsername = ({ username, slackID, id }) =>
  hasEmail(username) ? slackID || id || "scrapbooker" : username;

export const hideEmailMentions = (text) =>
  text
    .split(/(\s)/)
    .map((word) =>
      word.startsWith("@") && isEmail(word.slice(1)) ? "@hidden-email" : word,
    )
    .join("");
