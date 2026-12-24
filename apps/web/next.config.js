const path = require('path')
const withMDX = require('@next/mdx')({ extension: /\.mdx?$/ })
const withBundleAnalyzer = require('@next/bundle-analyzer')({
  enabled: process.env.ANALYZE == 'true'
})

let nextConfig = withMDX({
  outputFileTracingRoot: path.join(__dirname, '../..'),
  pageExtensions: ['js', 'jsx', 'mdx'],
  trailingSlash: false,
  turbopack: {
    root: path.join(__dirname, '../..')
  },
  images: {
    deviceSizes: [320, 420, 640, 768, 1024, 1280],
    imageSizes: [18, 36, 54, 24, 48, 72, 96, 144],
    minimumCacheTTL: 2678400,
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'cachet.hackclub.com',
        pathname: '/users/*/r'
      },
      {
        protocol: 'https',
        hostname: 'dl.airtable.com'
      },
      {
        protocol: 'https',
        hostname: 'emoji.slack-edge.com'
      },
      {
        protocol: 'https',
        hostname: 'cloud-*.vercel.app'
      },
      {
        protocol: 'https',
        hostname: 'cloud-*.hack-club-bot.vercel.app'
      },
      {
        protocol: 'https',
        hostname: '*-hack-club-bot.vercel.app'
      },
      {
        protocol: 'https',
        hostname: 'avatars.slack-edge.com'
      },
      {
        protocol: 'https',
        hostname: 'secure.gravatar.com'
      },
      {
        protocol: 'https',
        hostname: 'i.imgur.com'
      },
      {
        protocol: 'https',
        hostname: 'www.gravatar.com'
      },
      {
        protocol: 'https',
        hostname: 'ca.slack-edge.com'
      },
      {
        protocol: 'https',
        hostname: 'scrapbook-into-the-redwoods.s3.amazonaws.com'
      },
      {
        protocol: 'https',
        hostname: 'scrapbook-into-the-redwoods.s3.us-east-1.amazonaws.com'
      },
      {
        protocol: 'https',
        hostname: 'imgutil.s3.us-east-2.amazonaws.com'
      },
      {
        protocol: 'https',
        hostname: 'user-cdn.hackclub-assets.com'
      },
      {
        protocol: 'https',
        hostname: 'avatars.githubusercontent.com'
      },
      {
        protocol: 'https',
        hostname: 'raw.githubusercontent.com'
      },
      {
        protocol: 'https',
        hostname: 'image.mux.com'
      }
    ],
    formats: ['image/avif', 'image/webp']
  },
  async rewrites() {
    return [
      { source: '/summer', destination: '/r/summer-of-making' },
      { source: '/new', destination: '/' },
      {
        source: '/avatar/:username',
        destination: '/api/users/:username/avatar'
      },
      {
        source: '/:username.png',
        destination: '/api/users/:username/avatar'
      },
      {
        source: '/:username.rss',
        destination: '/api/rss/:username'
      },
      {
        source: '/auth/error/:path*',
        destination: '/404'
      },
      {
        source: '/api/auth/oauth2/callback/:path*',
        destination: '/api/auth/callback/:path*'
      }
    ]
  },
  async redirects() {
    return [
      {
        source: '/attachments/:path*',
        destination: 'https://dl.airtable.com/.attachmentThumbnails/:path*',
        permanent: false
      },
      {
        source: '/customizer/:path*',
        destination: 'https://scrapbook-customizer.vercel.app/:path*',
        permanent: false
      },
      {
        source: '/api/emoji',
        destination: 'https://badger.hackclub.dev/api/emoji',
        permanent: false
      }
    ]
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'Access-Control-Allow-Origin', value: '*' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' }
        ]
      },
      {
        source: '/api/css',
        headers: [
          {
            key: 'Cache-Control',
            value: 'private, no-store, max-age=0'
          }
        ]
      }
    ]
  }
})

module.exports = withBundleAnalyzer(nextConfig)
