import React from 'react'
import { Toaster } from 'react-hot-toast'
import { useRouter } from 'next/router'
import Nav from '../components/nav'
import Analytics from '../components/analytics'
import LoadingBar from '../components/nprogress'
import '../public/app.css'
import '../public/clubs.css'
import '../public/emoji-picker.css'
import '../public/fonts.css'
import '../public/heatmap.css'
import '../public/inputs.css'
import '../public/mentions.css'
import '../public/nav.css'
import '../public/nprogress.css'
import '../public/overlay.css'
import '../public/posts.css'
import '../public/profiles.css'

const App = ({ Component, pageProps }) => {
  const router = useRouter()

  return (
    <>
      <LoadingBar />
      <Toaster />
      {!router?.query?.embed && <Nav />}
      <Component {...pageProps} />
      <Analytics />
    </>
  )
}

export default App
