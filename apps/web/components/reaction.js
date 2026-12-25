import Link from 'next/link'
import { EmojiImg } from './emoji'
import { startCase } from 'lodash-es'
import toast from 'react-hot-toast'

async function clickEmoji(name, postID, refresh) {
  toast
    .promise(
      fetch(
        `/api/web/reactions/click?emojiName=${encodeURIComponent(name)}&post=${encodeURIComponent(postID)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' }
        }
      ),
      {
        loading: 'Clicking...',
        success: 'Success!',
        error: 'An unexpected error occured - please try again.'
      }
    )
    .then(() => {
      refresh?.(postID)
    })
}

const Reaction = ({
  name,
  char,
  url,
  postID,
  authStatus,
  usersReacted,
  authSession,
  refresh
}) => {
  let children = (
    <>
      <EmojiImg src={url} char={char} name={name} width={24} height={24} />
    </>
  )
  return authStatus == 'authenticated' ? (
    <button
      type="button"
      className={`post-reaction ${
        usersReacted.includes(authSession.user.id) ? 'post-reaction-active' : ''
      }`}
      aria-label={startCase(name)}
      title={startCase(name)}
      onClick={() => clickEmoji(name, postID, refresh)}
    >
      {children}
    </button>
  ) : (
    <Link href={`/r/${name}`} className="post-reaction" title={startCase(name)}>
      {children}
    </Link>
  )
}

export default Reaction
