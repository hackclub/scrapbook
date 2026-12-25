import { useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { useSession } from '../lib/auth-client'

const ReportButton = ({ postId, authorId }) => {
  const { data: session, status } = useSession()
  const dialog = useRef(null)
  const [reason, setReason] = useState('')
  const [state, setState] = useState('idle')

  if (
    status !== 'authenticated' ||
    session.user.admin ||
    session.user.id === authorId
  )
    return null
  if (state === 'sent') return <p className="post-report-sent">Reported</p>

  const send = async event => {
    event.preventDefault()
    setState('sending')
    try {
      const response = await fetch('/api/web/post/report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: postId, reason })
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.message)
      dialog.current.close()
      setState('sent')
      toast.success('Thanks, we will take a look.')
    } catch (error) {
      setState('idle')
      toast.error(error.message || 'Could not send your report')
    }
  }

  return (
    <>
      <button
        type="button"
        className="post-report"
        onClick={() => dialog.current.showModal()}
      >
        Report
      </button>
      <dialog
        ref={dialog}
        className="report-dialog"
        aria-label="Report this post"
        onClick={event =>
          event.target === dialog.current && dialog.current.close()
        }
      >
        <form onSubmit={send}>
          <h2>Report this post</h2>
          <textarea
            aria-label="What is wrong with it?"
            placeholder="What is wrong with it?"
            value={reason}
            onChange={event => setReason(event.target.value)}
            maxLength={1000}
            rows={3}
            required
            autoFocus
          />
          <div className="report-dialog-actions">
            <button
              type="button"
              className="post-report"
              onClick={() => dialog.current.close()}
            >
              Cancel
            </button>
            <button type="submit" disabled={state === 'sending'}>
              Send
            </button>
          </div>
        </form>
      </dialog>
    </>
  )
}

export default ReportButton
