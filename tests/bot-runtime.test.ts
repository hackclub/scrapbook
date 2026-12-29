import { afterAll, expect, mock, spyOn, test } from 'bun:test'
import * as bolt from '@slack/bolt'

// Keep the real Bolt HTTP receiver, but never authenticate or post to Slack.
class OfflineApp extends bolt.App {
  constructor(options) {
    super({ ...options, tokenVerificationEnabled: false })
    this.client.chat.postMessage = async () => ({ ok: true })
  }
}
mock.module('@slack/bolt', () => ({ ...bolt, App: OfflineApp }))
mock.module('node-fetch', () => ({
  default: async url => {
    if (url === slackVideo)
      return new Response('video', {
        headers: { 'content-type': 'binary/octet-stream' }
      })
    if (url === slackFile)
      return new Response('<!DOCTYPE html>', {
        headers: { 'content-type': 'text/html' }
      })
    if (url !== 'https://api.github.com/repos/hackclub/scrappy/commits/main') {
      throw new Error(`Unexpected network request: ${url}`)
    }
    return new Response(
      JSON.stringify({ commit: { message: 'Offline smoke test' } })
    )
  }
}))

const slackFile = 'https://files.slack.com/files-pri/T1-F1/cat.png'
const slackVideo = 'https://files.slack.com/files-pri/T1-F2/clip.MOV'
const originalCwd = process.cwd()
process.chdir(new URL('../apps/slack-bot', import.meta.url).pathname)
Object.assign(process.env, {
  PORT: '13101',
  SLACK_SIGNING_SECRET: 'offline-test-secret',
  SLACK_BOT_TOKEN: 'xoxb-offline-test',
  PLUGINS_AIRTABLE_API_KEY: 'offline-test',
  PLUGINS_AIRTABLE_BASE_ID: 'appOfflineTest',
  GRAPHITE_HOST: '127.0.0.1'
})
const { app } = await import('../apps/slack-bot/src/app.js')
const { execute } = await import('../apps/slack-bot/src/app.js')
const { t } = await import('../apps/slack-bot/src/lib/transcript.js')
const { getPublicFileUrl, isSlackFileUrl } =
  await import('../apps/slack-bot/src/lib/files.js')

// app.js starts its receiver asynchronously during module initialization.
for (let attempt = 0; attempt < 50; attempt++) {
  try {
    await fetch('http://127.0.0.1:13101')
    break
  } catch {
    await Bun.sleep(20)
  }
}

afterAll(async () => {
  await app.stop()
  process.chdir(originalCwd)
})

test('Bun loads the complete bot and serves its HTTP endpoint', async () => {
  const response = await fetch('http://127.0.0.1:13101')
  expect(response.status).toBe(200)
  expect(await response.text()).toBe('Hello World from Scrappy')
})

test('Bolt rejects unsigned Slack requests', async () => {
  const response = await fetch('http://127.0.0.1:13101/slack/events', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ type: 'url_verification', challenge: 'offline' })
  })
  expect(response.status).toBe(401)
})

test('Bolt 5.1 enforces its new 4 MB request limit', async () => {
  const response = await fetch('http://127.0.0.1:13101/slack/events', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ padding: 'x'.repeat(4 * 1024 * 1024) })
  })
  expect(response.status).toBe(413)
})

test('updated YAML parser loads the real transcript', () => {
  expect(
    t('startup.message', { latestCommitMsg: 'Offline smoke test' })
  ).toContain('Offline smoke test')
})

test('file URL validation still restricts credentials to Slack', () => {
  expect(isSlackFileUrl('https://files.slack.com/files-pri/example')).toBe(true)
  expect(isSlackFileUrl('https://slack.com.attacker.invalid/file')).toBe(false)
})

test('streak updates reject when user lookup fails', async () => {
  const users = await import('../apps/slack-bot/src/lib/users.js')
  const { incrementStreakCount } =
    await import('../apps/slack-bot/src/lib/streaks.js')
  const lookup = spyOn(users, 'getUserRecord').mockRejectedValueOnce(
    new Error('Offline lookup failure')
  )
  try {
    await expect(
      incrementStreakCount('offline-user', 'offline-channel', '', '0')
    ).rejects.toThrow('Offline lookup failure')
  } finally {
    lookup.mockRestore()
  }
})

test('streak resets are not reachable over HTTP', async () => {
  const streaks = await fetch('http://127.0.0.1:13101/api/streakResetter')
  expect(streaks.status).toBe(404)
})

test('streak resets only message people whose streak just ended', async () => {
  const { default: prisma } =
    await import('../apps/slack-bot/src/lib/prisma.js')
  const { resetStreaks } =
    await import('../apps/slack-bot/src/lib/resetStreaks.js')
  const hoursAgo = hours => new Date(Date.now() - hours * 60 * 60 * 1000)
  const posts = {
    fresh: hoursAgo(1),
    lapsed: hoursAgo(60),
    old: hoursAgo(9999)
  }
  const spies = [
    spyOn(prisma.accounts, 'findMany').mockResolvedValue(
      Object.keys(posts).map(id => ({
        id,
        slackID: id,
        username: id,
        displayStreak: true
      }))
    ),
    spyOn(prisma.updates, 'findFirst').mockImplementation(
      async ({ where }) => ({
        postTime: posts[where.accountsSlackID]
      })
    ),
    spyOn(prisma.accounts, 'updateMany').mockResolvedValue({ count: 1 }),
    spyOn(app.client.chat, 'postMessage').mockResolvedValue({ ok: true })
  ]
  try {
    await resetStreaks()
    expect(spies[2].mock.calls.map(([args]) => args.where.id)).toEqual([
      'lapsed',
      'old'
    ])
    expect(spies[3].mock.calls.map(([args]) => args.channel)).toEqual([
      'lapsed'
    ])
  } finally {
    for (const spy of spies) spy.mockRestore()
  }
})

test('banned accounts cannot post from Slack', async () => {
  const { default: prisma } =
    await import('../apps/slack-bot/src/lib/prisma.js')
  const { createUpdate } = await import('../apps/slack-bot/src/lib/updates.js')
  const lookup = spyOn(prisma.accounts, 'findUnique').mockResolvedValue({
    bannedAt: new Date()
  })
  const create = spyOn(prisma.updates, 'create').mockResolvedValue({ id: 'x' })
  try {
    expect(await createUpdate([], 'C1', '1', 'banned', 'hi')).toBeUndefined()
    expect(create).not.toHaveBeenCalled()
  } finally {
    lookup.mockRestore()
    create.mockRestore()
  }
})

test('a web page from Slack is never saved as a picture', async () => {
  expect(await getPublicFileUrl(slackFile, 'C1', 'U1')).toBeNull()
})

test('only the exact phrase asks to be forgotten', async () => {
  const { isForgetRequest } =
    await import('../apps/slack-bot/src/events/forget.js')
  expect(isForgetRequest(' Forget Scrapbook ')).toBe(true)
  for (const text of ["don't forget scrapbook!", 'forget scrapbook css', null])
    expect(isForgetRequest(text)).toBe(false)
})

test('a failing handler is logged instead of crashing the bot', async () => {
  const log = spyOn(console, 'error').mockImplementation(() => {})
  try {
    await execute(async () => {
      throw new Error('handler failed')
    })({ payload: { type: 'message' } })
    expect(log).toHaveBeenCalledTimes(1)
  } finally {
    log.mockRestore()
  }
})

test('forgetting a banned account deletes nothing', async () => {
  const { default: prisma } =
    await import('../apps/slack-bot/src/lib/prisma.js')
  const { forgetUser } = await import('../apps/slack-bot/src/lib/users.js')
  const remove = mock(async () => ({ count: 1 }))
  const transaction = spyOn(prisma, '$transaction').mockImplementation(run =>
    run({
      accounts: {
        findUnique: async () => ({ id: 'a', bannedAt: new Date() }),
        deleteMany: remove
      },
      updates: { deleteMany: remove }
    })
  )
  try {
    expect(await forgetUser('banned')).toBe('banned')
    expect(remove).not.toHaveBeenCalled()
  } finally {
    transaction.mockRestore()
  }
})

test('deleting a post deletes its files unless another post uses them', async () => {
  const { default: prisma } =
    await import('../apps/slack-bot/src/lib/prisma.js')
  const { default: s3 } = await import('../apps/slack-bot/src/lib/s3.js')
  const { deleteUpdate } = await import('../apps/slack-bot/src/lib/updates.js')
  const base = 'https://scrapbook.hackclub-assets.com/'
  const spies = [
    spyOn(prisma.updates, 'findMany').mockResolvedValue([
      {
        attachments: [
          base + 'mine.png',
          base + 'shared.png',
          base + 'videos/mine.mp4'
        ]
      }
    ]),
    spyOn(prisma.updates, 'deleteMany').mockResolvedValue({ count: 1 }),
    spyOn(prisma.updates, 'count').mockImplementation(async ({ where }) =>
      where.attachments.has.endsWith('shared.png') ? 1 : 0
    ),
    spyOn(prisma.accounts, 'count').mockResolvedValue(0)
  ]
  const send = spyOn(s3, 'send').mockResolvedValue({})
  try {
    await deleteUpdate('1.5')
    expect(send.mock.calls.map(([command]) => command.input.Key)).toEqual([
      'mine.png',
      'videos/mine.mp4',
      'videos/mine.jpg'
    ])
  } finally {
    for (const spy of [...spies, send]) spy.mockRestore()
  }
})

test('link previews do not count as an edit', async () => {
  const { default: prisma } =
    await import('../apps/slack-bot/src/lib/prisma.js')
  const { default: updated } =
    await import('../apps/slack-bot/src/events/updated.js')
  const find = spyOn(prisma.updates, 'findMany').mockResolvedValue([])
  const event = text => ({
    event: {
      channel: 'C1',
      message: { text, user: 'U1' },
      previous_message: { text: 'my project', ts: '1.000001' }
    }
  })
  await updated(event('my project'))
  expect(find).not.toHaveBeenCalled()
  await updated(event('my new project'))
  expect(find).toHaveBeenCalledTimes(1)
  find.mockRestore()
})

test('changes go to the copy of a post that the site shows', async () => {
  const { default: prisma } =
    await import('../apps/slack-bot/src/lib/prisma.js')
  const { findUpdate } = await import('../apps/slack-bot/src/lib/updates.js')
  const find = spyOn(prisma.updates, 'findMany').mockResolvedValue([
    { id: 'hidden', accountsID: null },
    { id: 'shown', accountsID: 'a1' }
  ])
  expect((await findUpdate('1.000001')).id).toBe('shown')
  find.mockRestore()
})

test('only new uploads are sent to the video worker', async () => {
  const { isUnprocessed } = await import('../apps/slack-bot/src/lib/videos.js')
  const base = 'https://scrapbook.hackclub-assets.com/'
  expect(isUnprocessed(base + 'web/me/a.MOV')).toBe(true)
  expect(isUnprocessed(base + 'videos/web/me/a.mp4')).toBe(false)
  expect(isUnprocessed(base + 'web/me/a.png')).toBe(false)
  expect(isUnprocessed('https://example.com/a.mp4')).toBe(false)
})

test('slack videos without a real content type are accepted', async () => {
  const { default: s3 } = await import('../apps/slack-bot/src/lib/s3.js')
  const send = spyOn(s3, 'send').mockResolvedValue({})
  try {
    expect(await getPublicFileUrl(slackVideo)).toEndWith('-clip.MOV')
    expect(send.mock.calls[0][0].input.ContentType).toBe('video/quicktime')
  } finally {
    send.mockRestore()
  }
})

test('exports list every attachment and mark the ones that are gone', async () => {
  const { exportFiles } = await import('../apps/slack-bot/src/lib/exports.js')
  const { default: s3 } = await import('../apps/slack-bot/src/lib/s3.js')
  const base = 'https://scrapbook.hackclub-assets.com/'
  const send = spyOn(s3, 'send').mockImplementation(async ({ input }) => {
    if (input.Key === 'gone.png')
      throw Object.assign(new Error('gone'), { name: 'NoSuchKey' })
    return { Body: input.Key }
  })
  const profile = { id: 'me', avatar: null, customAudioURL: null }
  const post = {
    id: 'p1',
    text: 'with @friend@example.test',
    attachments: [base + 'a%20b.PNG', base + 'gone.png'],
    emojiReactions: [{ emojiTypeName: 'tada', usersReacted: ['U1', 'U2'] }]
  }
  try {
    const files = await Array.fromAsync(exportFiles(profile, [post]))
    expect(files.map(file => file.name)).toEqual([
      'attachments/p1-1.png',
      'export.json'
    ])
    expect(files[0].input).toBe('a b.PNG')
    expect(JSON.parse(files[1].input).posts).toEqual([
      {
        id: 'p1',
        text: 'with @hidden-email',
        attachments: [
          { url: base + 'a%20b.PNG', file: 'attachments/p1-1.png' },
          { url: base + 'gone.png', file: null }
        ],
        reactions: [{ emoji: 'tada', count: 2 }]
      }
    ])

    send.mockRejectedValue(new Error('storage is down'))
    await expect(Array.fromAsync(exportFiles(profile, [post]))).rejects.toThrow(
      'storage is down'
    )
  } finally {
    send.mockRestore()
  }
})

test('an export that finishes after its account was deleted is removed', async () => {
  const { default: prisma } =
    await import('../apps/slack-bot/src/lib/prisma.js')
  const { default: s3 } = await import('../apps/slack-bot/src/lib/s3.js')
  const { processExports } =
    await import('../apps/slack-bot/src/lib/exports.js')
  const job = { accountId: 'me', attempts: 0, updatedAt: new Date() }
  const spies = [
    spyOn(prisma.profileExport, 'findMany').mockResolvedValue([]),
    spyOn(prisma.profileExport, 'findFirst').mockResolvedValue(job),
    spyOn(prisma.profileExport, 'updateMany').mockImplementation(
      async ({ data }) => ({ count: data.status === 'ready' ? 0 : 1 })
    ),
    spyOn(prisma.accounts, 'findUnique').mockResolvedValue({ id: 'me' }),
    spyOn(prisma.updates, 'findMany').mockResolvedValue([])
  ]
  const send = spyOn(s3, 'send').mockResolvedValue({ ETag: 'x' })
  try {
    await processExports()
    expect(
      send.mock.calls.map(([command]) => [
        command.constructor.name,
        command.input.Bucket,
        command.input.Key
      ])
    ).toEqual([
      ['PutObjectCommand', 'hackclub-scrapbook-exports', 'me.zip'],
      ['DeleteObjectCommand', 'hackclub-scrapbook-exports', 'me.zip']
    ])
  } finally {
    for (const spy of [...spies, send]) spy.mockRestore()
  }
})
