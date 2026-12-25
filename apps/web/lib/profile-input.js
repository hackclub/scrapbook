import { isAvatarUrl } from './avatar'
import { parseCssUrl } from './css-url'

export function profileInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body))
    throw new Error('Invalid profile')
  const data = { ...body }
  for (const field of [
    'username',
    'pronouns',
    'website',
    'github',
    'avatar',
    'cssURL'
  ]) {
    const value = data[field]
    if (value != null && (typeof value !== 'string' || value.length > 2000)) {
      throw new Error('Invalid profile field')
    }
  }
  for (const field of ['website', 'github', 'avatar']) {
    const value = data[field]
    if (!value) continue
    const url = new URL(
      /^[a-z][a-z\d+.-]*:/i.test(value) ? value : `https://${value}`
    )
    if (
      !['https:', 'http:'].includes(url.protocol) ||
      url.username ||
      url.password
    )
      throw new Error('Invalid website URL')
    data[field] = url.href
  }
  if (data.avatar && !isAvatarUrl(data.avatar))
    throw new Error('Invalid avatar host')
  if (data.cssURL) data.cssURL = parseCssUrl(data.cssURL).href
  return data
}
