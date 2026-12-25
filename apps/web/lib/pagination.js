export function postLimit(value) {
  const limit = Number(value)
  return Number.isFinite(limit) && limit > 0
    ? Math.max(1, Math.min(Math.floor(limit), 300))
    : 200
}

export const postCursor = ({ postTime, id }) =>
  postTime ? `${new Date(postTime).toISOString()}_${id}` : null

export function olderThan(cursor) {
  if (typeof cursor !== 'string') return {}
  const split = cursor.indexOf('_')
  const postTime = new Date(cursor.slice(0, split))
  const id = cursor.slice(split + 1)
  if (split < 1 || !id || Number.isNaN(postTime.getTime())) return {}
  return {
    AND: [
      { postTime: { lte: postTime } },
      { OR: [{ postTime: { lt: postTime } }, { id: { lt: id } }] }
    ]
  }
}
