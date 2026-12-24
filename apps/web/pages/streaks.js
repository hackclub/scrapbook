import Head from 'next/head'
import Meta from '@hackclub/meta'
import { StaticMention } from '../components/mention'
import { orderBy } from 'lodash-es'
import { getUserStreaks } from './api/streaks'

const topStreaks = (users, field) => orderBy(users, field, 'desc').slice(0, 15)

const StreaksPage = ({ current = [], allTime = [] }) => {
  return (
    <>
      <Meta
        as={Head}
        name="Hack Club Scrapbook"
        title="Streaks"
        description="A daily streak system & portfolio for your projects. Join the Hack Club community & get yours started."
        image="https://scrapbook.hackclub-assets.com/cdn/cloud-53i932gta-hack-club-bot/0scrapbook.jpg"
      />
      <h1>Who's got the highest streak?</h1>
      <main className="container">
        <div>
          <h2>Current</h2>
          {current.length === 0 && <p>No streaks right now. Start one!</p>}
          {current.map(u => (
            <div key={u.id} className="item">
              <StaticMention user={u} />
              <p>{u.streakCount}&nbsp;🔥</p>
            </div>
          ))}
        </div>
        <div>
          <h2>All time</h2>
          {allTime.map(u => (
            <div key={u.id} className="item">
              <StaticMention user={u} />
              <p>{u.maxStreaks}&nbsp;🔥</p>
            </div>
          ))}
        </div>
      </main>
      <style jsx global>{`
        .container {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 24px 64px;
          place-content: center;
          place-items: start center;
          place-self: center;
          max-width: 1000px !important;
          font-size: 20px !important;
          line-height: 1.625;
        }
        h1 {
          color: var(--colors-orange);
          font-family: var(--fonts-display);
          margin: 0;
          font-size: 36px;
          text-align: center;
          line-height: 1;
          padding: 16px;
        }
        .item {
          display: flex;
          flex-direction: row;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 0.5em;
          width: min(350px, calc(100vw - 48px));
        }
        @media (max-width: 800px) {
          .container {
            grid-template-columns: 1fr;
          }
        }
        @media (min-width: 32em) {
          h1 {
            font-size: 36px;
          }
        }
        @media (min-width: 48em) {
          h1 {
            font-size: 48px;
          }
        }
        a {
          color: var(--colors-purple);
          text-decoration: none;
        }
        a:hover,
        a:focus {
          text-decoration: underline;
          text-decoration-style: wavy;
          text-underline-position: under;
        }
        @supports (-webkit-background-clip: text) {
          h1 {
            background-image: radial-gradient(
              ellipse farthest-corner at top left,
              var(--colors-yellow),
              var(--colors-orange)
            );
            background-repeat: no-repeat;
            -webkit-background-clip: text;
            -webkit-text-fill-color: transparent;
          }
        }
      `}</style>
    </>
  )
}

export default StreaksPage

export const getStaticProps = async () => {
  try {
    const users = await getUserStreaks()
    return {
      props: {
        current: topStreaks(
          users.filter(u => u.slackID !== 'U035D3VA7R7' && u.streakCount > 0),
          'streakCount'
        ),
        allTime: topStreaks(users, 'maxStreaks')
      },
      revalidate: 60
    }
  } catch {
    return {
      props: {},
      revalidate: 10
    }
  }
}
