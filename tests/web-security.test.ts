import { afterEach, expect, mock, spyOn, test } from 'bun:test'
import { parseUserInput } from 'better-auth/db'
import { olderThan, postCursor, postLimit } from '../apps/web/lib/pagination'
import { requireMutation } from '../apps/web/lib/request-security'
import { publicProfile } from '../apps/web/lib/public-profile'
import { profileInput } from '../apps/web/lib/profile-input'
import { isAvatarUrl } from '../apps/web/lib/avatar'
import { ownedUploadKey } from '../apps/web/lib/uploads'
import {
  enrichPublicProfile,
  getCachetImage,
  profileAvatar
} from '../apps/web/lib/cachet'

let currentSession: any = null
const database = {
  club: {
    findFirst: mock(async () => ({ id: 'club-a', customDomain: null })),
    update: mock(async args => args.data)
  },
  clubMember: {
    deleteMany: mock(async () => ({ count: 0 })),
    create: mock(async args => args.data)
  },
  emojiType: {
    findUnique: mock(async () => null),
    create: mock(async args => args.data)
  },
  emojiReactions: {
    findFirst: mock(async () => null),
    create: mock(async args => args.data),
    update: mock(async args => args.data),
    deleteMany: mock(async () => ({ count: 0 }))
  },
  updates: {
    findMany: mock(async () => []),
    findUnique: mock(async () => null),
    delete: mock(async () => ({}))
  },
  $transaction: mock(async queries => Promise.all(queries)),
  postReport: { updateMany: mock(async () => ({ count: 0 })) },
  accounts: {
    findUnique: mock(async () => null),
    create: mock(async args => args.data),
    findFirst: mock(async () => null),
    findMany: mock(async () => []),
    update: mock(async args => args.data)
  }
}
mock.module('../apps/web/lib/prisma', () => ({ default: database }))
const requireSession = async (req, res) => {
  if (!requireMutation(req, res)) return null
  if (!currentSession) {
    res.status(401).json({ error: true })
    return null
  }
  return currentSession
}
mock.module('../apps/web/lib/auth-session', () => ({
  requireServerAuthSession: requireSession,
  requireVerifiedWebUser: requireSession
}))
const deletedFiles = mock(async () => 0)
mock.module('../apps/web/lib/post-files', () => ({
  deletePostFiles: deletedFiles
}))
process.env.R2_ACCESS_KEY_ID = 'offline-test'
process.env.R2_SECRET_ACCESS_KEY = 'offline-test'
const { default: presign } = await import('../apps/web/pages/api/presigned-s3')
const { default: deletePost } =
  await import('../apps/web/pages/api/web/post/delete')
const { default: editClub } =
  await import('../apps/web/pages/api/web/clubs/[id]/edit')
const { default: removeMember } =
  await import('../apps/web/pages/api/web/clubs/[id]/remove-member')
const { default: editProfile } =
  await import('../apps/web/pages/api/web/profile/edit')
const { default: addMember } =
  await import('../apps/web/pages/api/web/clubs/[id]/add-member')
const { default: newReaction } =
  await import('../apps/web/pages/api/web/reactions/new')
const { withUsers } = await import('../apps/web/pages/api/posts')
const { default: rss } = await import('../apps/web/pages/api/rss/[username]')
const originalFetch = globalThis.fetch

afterEach(() => {
  globalThis.fetch = originalFetch
  currentSession = null
  for (const model of Object.values(database))
    for (const method of Object.values(model)) method.mockClear()
  deletedFiles.mockClear()
})
function response() {
  return {
    headers: new Map(),
    code: 200,
    body: undefined as any,
    setHeader(name, value) {
      this.headers.set(name, value)
    },
    status(code) {
      this.code = code
      return this
    },
    json(body) {
      this.body = body
      return this
    },
    send(body) {
      return this.json(body)
    }
  }
}
function request(overrides = {}) {
  return {
    method: 'POST',
    headers: {
      host: 'scrapbook.test',
      origin: 'https://scrapbook.test',
      'content-type': 'application/json'
    },
    query: { id: 'club-a' },
    body: {},
    ...overrides
  }
}

for (const req of [
  request({ method: 'GET' }),
  request({
    headers: {
      host: 'scrapbook.test',
      origin: 'https://evil.test',
      'content-type': 'application/json'
    }
  }),
  request({
    headers: { host: 'scrapbook.test', 'content-type': 'text/plain' }
  }),
  request({
    headers: {
      host: 'scrapbook.test',
      'content-type': 'application/x-www-form-urlencoded'
    }
  }),
  request({
    headers: {
      host: 'scrapbook.test',
      'content-type': 'application/json',
      'sec-fetch-site': 'same-site'
    }
  })
])
  test('cookie-authenticated mutation rejects unsafe methods and cross-site requests', () => {
    expect(requireMutation(req, response())).toBe(false)
  })

test('same-origin JSON mutations are permitted', () => {
  expect(requireMutation(request(), response())).toBe(true)
})

test('club edits reject signed-in non-admins before database or domain calls', async () => {
  currentSession = {
    user: { id: 'me', ClubMember: [{ clubId: 'club-a', admin: false }] }
  }
  const fetcher = spyOn(globalThis, 'fetch').mockRejectedValue(
    new Error('Must not call Vercel')
  )
  const res = response()
  await editClub(request({ body: { id: 'club-a', name: 'Taken over' } }), res)
  expect(res.code).toBe(403)
  expect(database.club.findFirst).not.toHaveBeenCalled()
  expect(database.club.update).not.toHaveBeenCalled()
  expect(fetcher).not.toHaveBeenCalled()
})

test('club edit uses route id and excludes nested membership and post writes', async () => {
  currentSession = {
    user: { id: 'me', ClubMember: [{ clubId: 'club-a', admin: true }] }
  }
  const res = response()
  await editClub(
    request({
      body: {
        id: 'victim-club',
        name: 'My club',
        members: { deleteMany: {} },
        updates: { deleteMany: {} }
      }
    }),
    res
  )
  expect(res.code).toBe(200)
  const update = database.club.update.mock.calls[0][0]
  expect(update.where).toEqual({ id: 'club-a' })
  expect(update.data.members).toBeUndefined()
  expect(update.data.updates).toBeUndefined()
  expect(update.data.id).toBeUndefined()
})

test('member deletion is constrained to the club the caller administers', async () => {
  currentSession = {
    user: { id: 'me', ClubMember: [{ clubId: 'club-a', admin: true }] }
  }
  const res = response()
  await removeMember(request({ body: { member: 'membership-in-club-b' } }), res)
  expect(database.clubMember.deleteMany.mock.calls[0][0].where).toEqual({
    id: 'membership-in-club-b',
    clubId: 'club-a'
  })
  expect(res.code).toBe(404)
})

test('profile editing cannot replace identity-owned email', async () => {
  currentSession = { user: { id: 'me' } }
  const res = response()
  await editProfile(
    request({
      body: {
        username: 'myname',
        email: 'victim@example.test',
        verificationStatus: 'verified',
        slackID: 'UVICTIM'
      }
    }),
    res
  )
  expect(res.code).toBe(200)
  const data = database.accounts.update.mock.calls[0][0].data
  expect(data.email).toBeUndefined()
  expect(data.verificationStatus).toBeUndefined()
  expect(data.slackID).toBeUndefined()
})

test('public profiles never include private or future account fields', () => {
  const result = publicProfile({
    username: 'test',
    avatar: 'https://example.test/photo.png',
    email: 'private@example.test',
    identityId: 'private',
    webhookURL: 'https://private.test/token',
    verificationStatus: 'verified',
    timezone: 'private',
    futureSecret: 'private',
    authAccounts: [{ accessToken: 'private' }]
  })
  expect(result).toEqual({
    username: 'test',
    avatar: 'https://example.test/photo.png'
  })
})

for (const body of [
  { website: 'javascript:alert(1)?https://example.com' },
  { website: 'data:text/html,hello' },
  { avatar: 'file:///etc/hostname' },
  { avatar: 'https://attacker.test/pixel.png' },
  { cssURL: 'https://attacker.test/style.css' }
])
  test('profile URL validation rejects executable and untrusted destinations', () => {
    expect(() => profileInput(body)).toThrow()
  })

test('attachment cleanup cannot delete another user or legacy object', () => {
  const base = 'https://scrapbook.hackclub-assets.com/'
  expect(ownedUploadKey(base + 'web/me/file.png', 'me')).toBe('web/me/file.png')
  for (const url of [
    base + 'web/victim/file.png',
    base + 'legacy.png',
    'https://scrapbook.hackclub-assets.com.attacker.test/web/me/file.png',
    base + 'web/me/%2e%2e/victim.png'
  ]) {
    expect(ownedUploadKey(url, 'me')).toBeNull()
  }
})

test('Cachet replaces Slack-hosted avatars and preserves custom uploads', () => {
  expect(
    profileAvatar({
      slackID: 'U0123456789',
      avatar: 'https://avatars.slack-edge.com/old.png'
    })
  ).toBe('https://scrapbook.hackclub.com/api/cachet/users/U0123456789.png')
  expect(
    profileAvatar({
      slackID: 'U0123456789',
      avatar: 'https://example.test/custom.png'
    })
  ).toBe('https://example.test/custom.png')
})

test('Cachet enrichment is cached, uses public fields, and preserves chosen pronouns', async () => {
  const fetcher = spyOn(globalThis, 'fetch').mockResolvedValue(
    new Response(
      JSON.stringify({
        userId: 'U1111111111',
        displayName: 'Cached name',
        pronouns: 'they/them',
        realName: 'Private',
        email: 'private'
      })
    )
  )
  const profile = {
    username: 'local-name',
    slackID: 'U1111111111',
    pronouns: 'she/her'
  }
  const result = await enrichPublicProfile(profile)
  expect(result).toEqual({ ...profile, displayName: 'Cached name' })
  await enrichPublicProfile(profile)
  expect(fetcher).toHaveBeenCalledTimes(1)
  expect(fetcher.mock.calls[0][0]).toBe(
    'https://cachet.hackclub.com/users/U1111111111'
  )
})

test('Cachet placeholders and outages preserve the local profile', async () => {
  spyOn(globalThis, 'fetch')
    .mockResolvedValueOnce(new Response('{}', { status: 202 }))
    .mockRejectedValueOnce(new Error('offline'))
  for (const slackID of ['U2222222222', 'U3333333333']) {
    const profile = { username: 'local-name', slackID, pronouns: 'they/them' }
    expect(await enrichPublicProfile(profile)).toEqual(profile)
  }
})

test('member removal rejects a missing id rather than deleting every membership', async () => {
  currentSession = {
    user: { id: 'me', ClubMember: [{ clubId: 'club-a', admin: true }] }
  }
  const res = response()
  await removeMember(request(), res)
  expect(res.code).toBe(400)
  expect(database.clubMember.deleteMany).not.toHaveBeenCalled()
})

test('public post limits bound oversized, negative and fractional input', () => {
  expect(postLimit('100000000')).toBe(300)
  expect(postLimit('-10')).toBe(200)
  expect(postLimit('Infinity')).toBe(200)
  expect(postLimit('0.5')).toBe(1)
})

test('Better Auth rejects client identity escalation while first login persists trusted identity', async () => {
  const previousRedirect = process.env.IDENTITY_REDIRECT_URI
  process.env.IDENTITY_REDIRECT_URI =
    'http://localhost/api/auth/callback/hackclub-identity'
  try {
    const { getAuth, consolidateIdentityAccount } =
      await import('../apps/web/lib/auth')
    const auth = getAuth()
    for (const [field, value] of Object.entries({
      slackID: 'U0123456789',
      identityId: 'identity',
      verificationStatus: 'verified',
      legacyEmailVerified: new Date(),
      username: 'victim'
    })) {
      expect(() =>
        parseUserInput(auth.options, { [field]: value }, 'update')
      ).toThrow()
    }
    const account = await consolidateIdentityAccount({
      id: 'identity',
      primary_email: 'me@example.test',
      slack_id: 'U0123456789',
      verification_status: 'verified',
      first_name: 'Test'
    })
    expect(account.slackID).toBe('U0123456789')
    expect(account.verificationStatus).toBe('verified')
    expect(account.authEmailVerified).toBe(true)
    expect(database.accounts.create).toHaveBeenCalledTimes(1)
  } finally {
    if (previousRedirect === undefined) delete process.env.IDENTITY_REDIRECT_URI
    else process.env.IDENTITY_REDIRECT_URI = previousRedirect
  }
})

test('avatars never expose an email hash', () => {
  const gravatar = 'https://secure.gravatar.com/avatar/0123456789abcdef.jpg'
  expect(profileAvatar({ slackID: 'U0123456789', avatar: gravatar })).toBe(
    'https://scrapbook.hackclub.com/api/cachet/users/U0123456789.png'
  )
  const profile = { id: 'account', username: 'test' }
  expect(publicProfile({ ...profile, email: 'a@example.test' }).avatar).toBe(
    publicProfile({ ...profile, email: 'b@example.test' }).avatar
  )
})

test('dead avatar hosts and saved Cachet links use Cachet, and stay savable', () => {
  const slackID = 'U0123456789'
  const url = profileAvatar({ slackID })
  expect(isAvatarUrl(url)).toBe(true)
  for (const avatar of [
    url,
    'https://dl.airtable.com/.attachments/a.png',
    'https://scrapbook-into-the-redwoods.s3.us-east-1.amazonaws.com/a.png',
    'https://cachet.hackclub.com/users/U0123456789/r'
  ])
    expect(profileAvatar({ slackID, avatar })).toBe(url)
})

test('Cachet images are requested as Scrapbook and reject bad names', async () => {
  const imageUrl = 'https://emoji.slack-edge.com/T/yay/1.png'
  const fetcher = spyOn(globalThis, 'fetch').mockResolvedValue(
    new Response(JSON.stringify({ imageUrl }))
  )
  fetcher.mockClear()
  expect(await getCachetImage('emojis', 'yay')).toEqual({
    status: 200,
    url: imageUrl
  })
  const [url, options] = fetcher.mock.calls[0]
  expect(url).toBe('https://cachet.hackclub.com/emojis/yay')
  expect(options.headers['User-Agent']).toStartWith('Scrapbook')
  for (const [type, id] of [
    ['emojis', '../users/U1'],
    ['emojis', '..'],
    ['users', 'nope'],
    ['admin', 'yay'],
    ['constructor', 'yay']
  ])
    expect(await getCachetImage(type, id)).toEqual({ status: 404 })
  expect(fetcher).toHaveBeenCalledTimes(1)
})

test('avatar redirects only accept known image hosts', () => {
  expect(isAvatarUrl('https://avatars.slack-edge.com/a.png')).toBe(true)
  for (const url of [
    'https://attacker.test/a.png',
    'http://i.imgur.com/a.png',
    'https://cloud-x-hack-club-bot.vercel.app/a.png',
    '//attacker.test',
    null
  ])
    expect(isAvatarUrl(url)).toBe(false)
})

test('adding a member takes a username and never creates or looks up by email', async () => {
  currentSession = {
    user: { id: 'me', ClubMember: [{ clubId: 'club-a', admin: true }] }
  }
  const byEmail = response()
  await addMember(request({ body: { email: 'victim@example.test' } }), byEmail)
  expect(byEmail.code).toBe(400)
  expect(database.accounts.findUnique).not.toHaveBeenCalled()

  const unknown = response()
  await addMember(request({ body: { username: 'nobody' } }), unknown)
  expect(unknown.code).toBe(404)
  expect(database.accounts.create).not.toHaveBeenCalled()

  database.accounts.findUnique.mockResolvedValueOnce({
    id: 'friend',
    ClubMember: []
  } as any)
  const added = response()
  await addMember(
    request({ body: { username: '@friend', admin: 'yes' } }),
    added
  )
  expect(added.body).toEqual({ added: true })
  expect(database.clubMember.create.mock.calls[0][0].data).toEqual({
    clubId: 'club-a',
    accountId: 'friend',
    admin: false
  })
})

test('reactions cannot register an arbitrary image as an emoji', async () => {
  currentSession = { user: { id: 'me' } }
  const query = { post: 'post', emojiName: 'custom' }
  for (const emoji of ['https://attacker.test/pixel.png', 'text', undefined]) {
    const res = response()
    await newReaction(request({ query: { ...query, emoji } }), res)
    expect(res.code).toBe(400)
  }
  expect(database.emojiType.create).not.toHaveBeenCalled()
  const res = response()
  await newReaction(request({ query: { ...query, emoji: '❤️' } }), res)
  expect(res.code).toBe(200)
  expect(database.emojiReactions.create).toHaveBeenCalledTimes(1)
})

test('posts without a Slack id are not attributed to another web-only user', async () => {
  database.accounts.findMany.mockResolvedValueOnce([
    { id: 'other', slackID: null }
  ] as any)
  const [post] = await withUsers([
    { id: 'post', accountsID: 'missing', accountsSlackID: null }
  ])
  expect(post.user).toBeNull()
})

test('an RSS feed for an unknown user does not query posts', async () => {
  const res = { ...response(), send: mock(() => {}) }
  await rss(request({ query: { username: 'nobody' } }), res)
  expect(res.code).toBe(404)
  expect(database.updates.findMany).not.toHaveBeenCalled()
})

test('upload links only accept the declared file type and size', async () => {
  currentSession = { user: { id: 'me' } }
  const upload = async query => {
    const res = response()
    await presign(request({ query }), res)
    return res
  }
  const file = { filename: 'a.png', filetype: 'image/png', size: '4' }
  const { body } = await upload(file)
  expect(new URL(body.signedUrl).searchParams.get('X-Amz-SignedHeaders')).toBe(
    'content-length;content-type;host'
  )
  expect((await upload({ ...file, filetype: 'text/html' })).code).toBe(400)
  expect((await upload({ ...file, size: undefined })).code).toBe(400)
  expect((await upload({ ...file, size: String(2 ** 40) })).code).toBe(413)
})

test('deleting a post removes its videos but not files of other people', async () => {
  currentSession = { user: { id: 'me' } }
  const base = 'https://scrapbook.hackclub-assets.com/web/'
  database.updates.findUnique.mockResolvedValueOnce({
    id: 'post',
    accountsID: 'me',
    attachments: [base + 'me/a.mp4', base + 'victim/b.png'],
    muxAssetIDs: ['video']
  } as any)
  const res = response()
  await deletePost(request({ body: { id: 'post' } }), res)
  expect(res.code).toBe(200)
  expect(deletedFiles.mock.calls[0]).toMatchObject([
    { attachments: [base + 'me/a.mp4'], muxAssetIDs: ['video'] }
  ])
})

test('posts by banned accounts are left out of every feed', async () => {
  const { getRawPosts } = await import('../apps/web/pages/api/posts')
  database.accounts.findMany.mockResolvedValueOnce([{ id: 'banned' }])
  database.updates.findMany.mockClear()
  await getRawPosts(10, { where: { accountsID: 'banned' } })
  expect(database.updates.findMany.mock.calls[0][0].where).toEqual({
    AND: [
      { accountsID: { not: null, notIn: ['banned'] } },
      { accountsID: 'banned' }
    ]
  })
})

test('only admins can delete posts of other people', async () => {
  const url = 'https://scrapbook.hackclub-assets.com/uuid-a.png'
  const post = {
    id: 'post',
    accountsID: 'author',
    attachments: [url],
    muxAssetIDs: []
  } as any
  const remove = async user => {
    currentSession = { user }
    database.updates.findUnique.mockResolvedValueOnce(post)
    const res = response()
    await deletePost(request({ body: { id: 'post' } }), res)
    return res.code
  }
  expect(await remove({ id: 'me' })).toBe(403)
  expect(database.updates.delete).not.toHaveBeenCalled()

  expect(await remove({ id: 'me', admin: true })).toBe(200)
  expect(database.updates.delete).toHaveBeenCalledTimes(1)
  expect(deletedFiles.mock.calls[0]).toMatchObject([{ attachments: [url] }])
  expect(database.postReport.updateMany.mock.calls[0]).toMatchObject([
    { data: { resolvedById: 'me', resolution: 'deleted' } }
  ])
})

test('paging continues after the last post, also when times are equal', () => {
  const postTime = new Date('2026-01-02T03:04:05.678Z')
  expect(olderThan(postCursor({ postTime, id: 'a_b' }))).toEqual({
    AND: [
      { postTime: { lte: postTime } },
      { OR: [{ postTime: { lt: postTime } }, { id: { lt: 'a_b' } }] }
    ]
  })
  for (const bad of [undefined, '', 'x', '_a', 'soon_a', ['a']])
    expect(olderThan(bad)).toEqual({})
})
