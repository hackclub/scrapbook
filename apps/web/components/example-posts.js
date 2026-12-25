import Post from './post'

const posts = [
  <Post
    key="cambrian"
    text="The Cambrian explosion of life on Earth."
    postedAt="530M yrs ago"
    attachments={[
      'https://scrapbook.hackclub-assets.com/cdn/cloud-lp0r5yk68/proteinlikes.png'
    ]}
    profile
    muted={0.625}
  />,
  <Post
    key="bang"
    text="The Big Bang begins the universe."
    postedAt="13.8B yrs ago"
    profile
    muted={0.375}
  />
]

const ExamplePosts = () => posts

export default ExamplePosts
