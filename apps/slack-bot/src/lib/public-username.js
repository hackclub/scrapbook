const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/;

export const hasEmail = (value) =>
  typeof value === "string" && EMAIL.test(value);

export const publicUsername = ({ username, slackID, id }) =>
  hasEmail(username) ? slackID || id || "scrapbooker" : username;
