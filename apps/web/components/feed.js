import { useEffect, useRef } from 'react'
import { uniqBy } from 'lodash-es'
import useSWRInfinite from 'swr/infinite'
import Posts from '../components/posts'

const PAGE_SIZE = 48
const LOAD_AHEAD = '1500px'

const fetcher = async url => {
  const response = await fetch(url)
  if (!response.ok) throw new Error('Could not load posts')
  return response.json()
}

const Feed = ({ src = '/api/posts', initialData = [], children, footer }) => {
  const end = useRef(null)
  const {
    data: pages,
    size,
    setSize,
    error,
    mutate
  } = useSWRInfinite(
    (index, previous) => {
      if (index === 0) return `${src}?max=${PAGE_SIZE}`
      const cursor = previous?.at(-1)?.cursor
      return cursor
        ? `${src}?max=${PAGE_SIZE}&before=${encodeURIComponent(cursor)}`
        : null
    },
    fetcher,
    {
      fallbackData: [initialData],
      refreshInterval: 60000,
      revalidateOnMount: false
    }
  )
  const posts = uniqBy(pages.flat(), 'id')
  const loading = pages.length < size
  const finished = !loading && !pages.at(-1)?.at(-1)?.cursor

  useEffect(() => {
    if (loading || finished || error) return
    const observer = new IntersectionObserver(
      ([entry]) => entry.isIntersecting && setSize(size => size + 1),
      { rootMargin: LOAD_AHEAD }
    )
    observer.observe(end.current)
    return () => observer.disconnect()
  }, [loading, finished, error, pages.length, setSize])

  const refresh = postId =>
    mutate(undefined, {
      // page is undefined until its first fetch, fallbackData is not cached
      revalidate: page => !page || page.some(post => post.id === postId)
    })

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
      <Posts posts={posts} refresh={refresh} />
      <div ref={end} className="feed-end" aria-live="polite">
        {error ? (
          <button type="button" onClick={() => mutate()}>
            Try again
          </button>
        ) : (
          !finished && 'Loading more posts...'
        )}
      </div>
      {finished && footer}
    </main>
  )
}

export default Feed
