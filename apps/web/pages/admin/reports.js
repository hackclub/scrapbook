import Head from 'next/head'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { useState } from 'react'
import toast from 'react-hot-toast'
import Post from '../../components/post'
import { getServerAuthSession } from '../../lib/auth-session'
import prisma from '../../lib/prisma'
import { publicUsername } from '../../lib/public-username'
import { transformPost, withUsers } from '../api/posts'

const formatDate = iso => iso.slice(0, 16).replace('T', ' ') + ' UTC'

const AccountLink = ({ account }) =>
  account ? (
    <Link href={`/${encodeURIComponent(publicUsername(account))}`}>
      @{publicUsername(account)}
    </Link>
  ) : (
    'a deleted account'
  )

const ReportCard = ({ item, act, busy }) => {
  const [banReason, setBanReason] = useState('')
  const { post, author, reports } = item
  const resolve = (deletePost, ban) => {
    const steps = [
      deletePost && 'delete this post and its files for good',
      ban && `ban @${publicUsername(author)}`
    ].filter(Boolean)
    if (steps.length && !window.confirm(`Really ${steps.join(' and ')}?`))
      return
    act('/api/web/admin/resolve', {
      reportId: reports[0].id,
      deletePost,
      ban,
      banReason
    })
  }
  const canBan = author && !author.admin && !author.bannedAt

  return (
    <article className="report">
      <div>
        {post ? (
          <Post {...post} muted={1} />
        ) : (
          <p className="report-gone">The author already deleted this post.</p>
        )}
        {(!post || post.text !== reports[0].postText) && (
          <>
            <h3>Text when it was reported</h3>
            <p className="report-text">{reports[0].postText || '(no text)'}</p>
          </>
        )}
      </div>
      <div>
        <p>
          Posted by <AccountLink account={author} />
          {author?.admin && ' (admin)'}
          {author?.bannedAt && ' (banned)'}
          {post?.slackUrl && (
            <>
              {', '}
              <a href={post.slackUrl} target="_blank" rel="noreferrer">
                see it in Slack
              </a>
            </>
          )}
        </p>
        <ul>
          {reports.map(report => (
            <li key={report.id}>
              <p className="report-text">{report.reason}</p>
              <small>
                <AccountLink account={report.reporter} />,{' '}
                {formatDate(report.createdAt)}
              </small>
            </li>
          ))}
        </ul>
        <div className="report-actions">
          <button
            className="post-report"
            disabled={busy}
            onClick={() => resolve(false, false)}
          >
            Dismiss
          </button>
          {post && (
            <button
              className="cta-red"
              disabled={busy}
              onClick={() => resolve(true, false)}
            >
              Delete post
            </button>
          )}
        </div>
        {canBan && (
          <>
            <label>
              Ban reason
              <input
                value={banReason}
                maxLength={1000}
                onChange={event => setBanReason(event.target.value)}
              />
            </label>
            <div className="report-actions">
              <button
                className="cta-red"
                disabled={busy || !banReason.trim()}
                onClick={() => resolve(false, true)}
              >
                Ban account
              </button>
              {post && (
                <button
                  className="cta-red"
                  disabled={busy || !banReason.trim()}
                  onClick={() => resolve(true, true)}
                >
                  Delete post + ban
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </article>
  )
}

const Reports = ({ open, resolved, banned }) => {
  const router = useRouter()
  const [busy, setBusy] = useState(false)

  const act = async (url, body) => {
    setBusy(true)
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.message)
      if (result.filesFailed)
        toast.error(
          `Post deleted, but ${result.filesFailed} of its files could not be. Check the server logs.`,
          { duration: 10000 }
        )
      else toast.success(result.unbanned ? 'Unbanned' : 'Done')
    } catch (error) {
      toast.error(error.message || 'Something went wrong')
    }
    await router.replace(router.asPath, undefined, { scroll: false })
    setBusy(false)
  }

  return (
    <main className="container reports">
      <Head>
        <title>Reports</title>
        <meta name="robots" content="noindex" />
      </Head>
      <h1>Reports</h1>
      {open.length === 0 && <p>Nothing to review.</p>}
      {open.map(item => (
        <ReportCard key={item.id} item={item} act={act} busy={busy} />
      ))}

      <h2>Banned accounts</h2>
      {banned.length === 0 && <p>Nobody is banned.</p>}
      <ul>
        {banned.map(account => (
          <li key={account.id} className="report-row">
            <span>
              @{publicUsername(account)}: {account.banReason} (
              {formatDate(account.bannedAt)})
            </span>
            <button
              disabled={busy}
              onClick={() =>
                window.confirm(`Unban @${publicUsername(account)}?`) &&
                act('/api/web/admin/unban', { accountId: account.id })
              }
            >
              Unban
            </button>
          </li>
        ))}
      </ul>

      <h2>Recently handled</h2>
      {resolved.length === 0 && <p>Nothing yet.</p>}
      <ul>
        {resolved.map(report => (
          <li key={report.id}>
            {report.resolution} by <AccountLink account={report.resolvedBy} />,{' '}
            {formatDate(report.resolvedAt)}. Post by{' '}
            <AccountLink account={report.author} />: {report.reason}
          </li>
        ))}
      </ul>
    </main>
  )
}

export default Reports

export const getServerSideProps = async ({ req, res }) => {
  const session = await getServerAuthSession(req)
  if (!session?.user.admin || session.user.bannedAt) return { notFound: true }
  res.setHeader('Cache-Control', 'private, no-store')

  const person = { select: { id: true, slackID: true, username: true } }
  const [reports, resolved, banned] = await Promise.all([
    prisma.postReport.findMany({
      where: { resolvedAt: null },
      orderBy: { createdAt: 'asc' },
      take: 200,
      include: {
        reporter: person,
        author: {
          select: { ...person.select, admin: true, bannedAt: true }
        }
      }
    }),
    prisma.postReport.findMany({
      where: { resolvedAt: { not: null } },
      orderBy: { resolvedAt: 'desc' },
      take: 30,
      include: { author: person, resolvedBy: person }
    }),
    prisma.accounts.findMany({
      where: { bannedAt: { not: null } },
      orderBy: { bannedAt: 'desc' },
      select: { ...person.select, bannedAt: true, banReason: true }
    })
  ])

  const groups = Map.groupBy(reports, report => report.updateId)
  const posts = await withUsers(
    await prisma.updates.findMany({
      where: { id: { in: [...groups.keys()] } },
      include: { emojiReactions: { include: { EmojiType: true } } }
    })
  )
  const postById = new Map(posts.map(post => [post.id, transformPost(post)]))
  const open = [...groups].map(([id, items]) => ({
    id,
    post: postById.get(id) ?? null,
    author: items[0].author,
    reports: items
  }))

  return { props: JSON.parse(JSON.stringify({ open, resolved, banned })) }
}
