import { useEffect, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { useSession } from '../lib/auth-client'

const CONFIRM_MS = 4000

const DeleteButton = ({ postId, authorId, onDelete }) => {
  const { data: session, status } = useSession()
  const dialog = useRef(null)
  const [deleting, setDeleting] = useState(false)
  const [confirming, setConfirming] = useState(false)

  useEffect(() => {
    if (!confirming) return
    const timer = setTimeout(() => setConfirming(false), CONFIRM_MS)
    return () => clearTimeout(timer)
  }, [confirming])

  if (status !== 'authenticated') return null
  const { admin, id } = session.user
  if (!admin && (!authorId || id !== authorId)) return null

  const remove = async event => {
    event.preventDefault()
    setDeleting(true)
    try {
      const response = await fetch('/api/web/post/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: postId })
      })
      if (!response.ok) throw new Error((await response.json()).message)
      dialog.current?.close()
      toast.success('Post deleted')
      onDelete()
    } catch (error) {
      setDeleting(false)
      toast.error(error.message || 'Could not delete your post')
    }
  }

  if (admin)
    return (
      <button
        type="button"
        className={`post-report ${confirming ? 'post-report-confirm' : ''}`}
        disabled={deleting}
        onClick={event => {
          if (confirming && event.detail < 2) remove(event)
          else setConfirming(true)
        }}
      >
        {confirming || deleting ? 'Really?' : 'Delete'}
      </button>
    )

  return (
    <>
      <button
        type="button"
        className="post-report"
        onClick={() => dialog.current.showModal()}
      >
        Delete
      </button>
      <dialog
        ref={dialog}
        className="report-dialog"
        aria-label="Delete this post"
        onClick={event =>
          event.target === dialog.current && dialog.current.close()
        }
      >
        <form onSubmit={remove}>
          <h2>Delete this post?</h2>
          <p>This also deletes its pictures, and can't be undone.</p>
          <div className="report-dialog-actions">
            <button
              type="button"
              className="post-report"
              onClick={() => dialog.current.close()}
            >
              Cancel
            </button>
            <button type="submit" disabled={deleting}>
              Delete
            </button>
          </div>
        </form>
      </dialog>
    </>
  )
}

export default DeleteButton
