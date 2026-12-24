// only for responses that are the same for everyone
const publicCache = (seconds, staleSeconds) => res =>
  res.setHeader(
    'Cache-Control',
    `public, max-age=0, s-maxage=${seconds}, stale-while-revalidate=${staleSeconds}`
  )

export const cacheFeed = publicCache(10, 60)
export const cacheList = publicCache(300, 3600)
