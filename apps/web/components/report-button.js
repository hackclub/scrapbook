import { useState } from 'react'
import toast from 'react-hot-toast'
import { useSession } from '../lib/auth-client'

const ReportButton = ({ postId, authorId }) => {
  const { data: session, status } = useSession()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [state, setState] = useState('idle')

  if (status !== 'authenticated' || session.user.id === authorId) return null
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
      setState('sent')
      toast.success('Thanks, we will take a look.')
    } catch (error) {
      setState('idle')
      toast.error(error.message || 'Could not send your report')
    }
  }

  if (!open)
    return (
      <button
        type="button"
        className="post-report"
        onClick={() => setOpen(true)}
      >
        Report
      </button>
    )

  return (
    <form className="post-report-form" onSubmit={send}>
      <label>
        What is wrong with this post?
        <textarea
          value={reason}
          onChange={event => setReason(event.target.value)}
          maxLength={1000}
          rows={3}
          required
          autoFocus
        />
      </label>
      <button type="submit" className="cta-red" disabled={state === 'sending'}>
        Send report
      </button>
      <button
        type="button"
        className="post-report"
        onClick={() => setOpen(false)}
      >
        Cancel
      </button>
    </form>
  )
}

export default ReportButton
