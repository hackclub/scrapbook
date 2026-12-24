import { useState } from 'react'
import useSWR from 'swr'
import Posts from '../components/posts'

const PAGE_SIZE = 48
const MAX_POSTS = 300

const fetcher = async url => {
  const response = await fetch(url)
  if (!response.ok) throw new Error('Could not load posts')
  return response.json()
}

const Feed = ({ src = '/api/posts', initialData = [], children, footer }) => {
  const [count, setCount] = useState(PAGE_SIZE)
  const key = `${src}?max=${count}`
  const { data: posts, isLoading } = useSWR(key, fetcher, {
    fallbackData: initialData,
    keepPreviousData: true,
    refreshInterval: 60000,
    revalidateOnMount: false
  })
  const hasMore = posts.length >= count && count < MAX_POSTS

  return (
    <main>
      <style jsx global>{`
        @media (prefers-color-scheme: dark) {
          :root {
            --colors-text: var(--colors-snow);
          }
        }
        .container {
          max-width: 999rem !important;
        }
      `}</style>
      {children}
      <Posts posts={posts} swrKey={key} />
      {hasMore || isLoading ? (
        <button
          type="button"
          className="load-more"
          disabled={isLoading}
          onClick={() => setCount(count + PAGE_SIZE)}
        >
          {isLoading ? 'Loading...' : 'Load more'}
        </button>
      ) : (
        footer
      )}
    </main>
  )
}

export default Feed
