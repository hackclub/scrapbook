import { useEffect } from 'react'
import Router from 'next/router'
import NProgress from 'nprogress'

const SHOW_AFTER_MS = 100

const LoadingBar = () => {
  useEffect(() => {
    let timer
    const start = (_url, { shallow } = {}) => {
      clearTimeout(timer)
      if (!shallow) timer = setTimeout(() => NProgress.start(), SHOW_AFTER_MS)
    }
    const done = () => {
      clearTimeout(timer)
      NProgress.done()
    }

    NProgress.configure({ showSpinner: false })
    Router.events.on('routeChangeStart', start)
    Router.events.on('routeChangeComplete', done)
    Router.events.on('routeChangeError', done)
    return () => {
      done()
      Router.events.off('routeChangeStart', start)
      Router.events.off('routeChangeComplete', done)
      Router.events.off('routeChangeError', done)
    }
  }, [])

  return null
}

export default LoadingBar
