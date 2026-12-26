import { useRef } from 'react'

const Video = ({ src }) => {
  const video = useRef(null)
  const poster = src.includes('/videos/')
    ? src.replace(/\.mp4$/, '.jpg')
    : undefined

  return (
    <video
      ref={video}
      className="post-attachment"
      src={src}
      poster={poster}
      width={384}
      height={216}
      controls
      playsInline
      loop
      preload={poster ? 'none' : 'metadata'}
      style={{ width: '100%', height: 'auto', aspectRatio: '16 / 9' }}
      onMouseEnter={() => video.current?.play().catch(() => {})}
      onMouseLeave={() => video.current?.pause()}
    />
  )
}

export default Video
