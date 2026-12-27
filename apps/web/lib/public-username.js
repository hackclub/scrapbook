const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/
const EMAIL_MENTION = /(^|\s)@[^\s@]+@[^\s@]+\.[^\s@]+/g

export const hasEmail = value => typeof value === 'string' && EMAIL.test(value)

export const publicUsername = ({ username, slackID, id }) =>
  hasEmail(username) ? slackID || id || 'scrapbooker' : username

export const hideEmailMentions = text =>
  text.replace(EMAIL_MENTION, '$1@hidden-email')
