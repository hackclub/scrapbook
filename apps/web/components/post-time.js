import { useEffect, useState } from 'react'
import { convertTimestampToDate, localTime } from '../lib/dates'

const PostTime = ({ postedAt }) => {
  const isDate = postedAt?.startsWith('20')
  const [text, setText] = useState(
    isDate ? convertTimestampToDate(postedAt) : postedAt
  )

  // the server doesn't know the reader's time zone or clock format
  useEffect(() => {
    if (!isDate) return
    const today = new Date().toDateString()
    setText(
      new Date(postedAt).toDateString() === today
        ? localTime(postedAt)
        : convertTimestampToDate(postedAt)
    )
  }, [postedAt, isDate])

  return (
    <time
      className="post-header-date"
      dateTime={postedAt}
      suppressHydrationWarning
    >
      {text}
    </time>
  )
}

export default PostTime
