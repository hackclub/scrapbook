export function externalUrl(value) {
  if (!value) return null
  const url = /^[a-z][a-z\d+.-]*:/i.test(value) ? value : `https://${value}`
  return URL.canParse(url) && /^https?:$/.test(new URL(url).protocol)
    ? new URL(url)
    : null
}
