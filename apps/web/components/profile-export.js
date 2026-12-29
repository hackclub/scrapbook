import { useState } from 'react'
import useSWR from 'swr'
import toast from 'react-hot-toast'
import { dt } from '../lib/dates'

const ENDPOINT = '/api/web/profile/export'

const load = async (url, options) => {
  const response = await fetch(url, options)
  const data = await response.json()
  if (!response.ok) throw new Error(data.message)
  return data
}

const isWorking = data => ['pending', 'running'].includes(data?.status)

const message = data => {
  if (isWorking(data))
    return "We're putting your export together. You can close this and come back for it later."
  if (data.status === 'ready')
    return `Your export is ready. You can download it until ${dt(data.expiresAt)}.`
  if (data.status === 'failed')
    return 'We could not finish your export. Please try again.'
  return 'Get a ZIP file with your profile and posts as JSON, plus all your attachments.'
}

export const ProfileExport = () => {
  const [requesting, setRequesting] = useState(false)
  const { data, error, mutate } = useSWR(ENDPOINT, url => load(url), {
    refreshInterval: data => (isWorking(data) ? 5000 : 0)
  })

  const request = async () => {
    setRequesting(true)
    try {
      const started = await load(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}'
      })
      mutate(started, { revalidate: false })
    } catch (error) {
      toast.error(error.message || 'Could not start your export')
    } finally {
      setRequesting(false)
    }
  }

  return (
    <section>
      <h2 style={{ fontSize: '1.5em', margin: '8px 0' }}>Export your data</h2>
      {data && <p style={{ margin: '0 0 12px' }}>{message(data)}</p>}
      {!data && error && <p>Could not load your export.</p>}
      <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
        {data?.status === 'ready' && (
          <button
            className="lg cta-green"
            onClick={() => window.location.assign(`${ENDPOINT}?download`)}
          >
            Download Your Export
          </button>
        )}
        {data?.canRequest && (
          <button
            className="lg cta-blue"
            disabled={requesting}
            onClick={request}
          >
            {data.status === 'ready' ? 'Make a New Export' : 'Start Export'}
          </button>
        )}
      </div>
    </section>
  )
}
