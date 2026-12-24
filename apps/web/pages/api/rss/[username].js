import RSS from 'rss'
import { getPosts, getProfile } from '../users/[username]'
import { cacheList } from '../../../lib/cache-control'

const BASE_URL = 'https://scrapbook.hackclub.com'

export default async (req, res) => {
  const profile = await getProfile(req.query.username)
  if (!profile?.username) return res.status(404).send('User not found')
  const { username } = profile

  const feed = new RSS({
    title: `${username}'s Hack Club Scrapbook`,
    feed_url: `${BASE_URL}/${username}.rss`,
    site_url: BASE_URL
  })

  const posts = await getPosts(profile)

  posts.forEach(({ text, attachments, mux }) => {
    feed.item({
      title: `${username}'s scrapbook update`,
      description: text,
      enclosure: attachments[0]
        ? { url: attachments[0] }
        : mux[0] && {
            url: `https://image.mux.com/${mux[0]}/thumbnail.jpg?width=512&fit_mode=pad&time=0`,
            type: 'image/jpg'
          }
    })
  })

  cacheList(res)
  res.setHeader('Content-type', 'application/rss+xml')
  res.send(feed.xml())
}
