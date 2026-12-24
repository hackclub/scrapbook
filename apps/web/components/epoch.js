const css = `
	.epoch-banner {
		margin-bottom: 16px;
		padding: 16px;
		padding-top: 24px;
		background-size: cover;
		background-position: center;
	  }
	  .nav {
		color: #fff;
		background: #FF4794;
	  }
	  .nav-link {
		color: #fff;
	  }
	  .post-text {
		margin-top: 0px; 
	  }
`

export const Epoch = () => (
  <div className="epoch-banner">
    <p className="post-text">
      <img
        src="https://scrapbook.hackclub-assets.com/cdn/cloud-itm512hmq-hack-club-bot/3epoch-header.png"
        width="400px"
      />
      <style>{`${css}
	  .epoch-banner {
		background-image: linear-gradient(0deg, rgba(0, 0, 0, 0.5) 2.96%, rgba(0, 0, 0,0.5) 100%), url("https://scrapbook.hackclub-assets.com/cdn/cloud-jk5wc8hg0-hack-club-bot/0aditya-prakash-v0gyal0lgie-unsplash.jpg");
	  }
	`}</style>
    </p>
  </div>
)

export const EpochBA = () => (
  <div className="epoch-banner">
    <p className="post-text">
      <img
        src="https://scrapbook.hackclub-assets.com/cdn/cloud-itm512hmq-hack-club-bot/2epoch-ba-header.png"
        width="400px"
      />
      <style>{`${css}
	  .epoch-banner {
		background-image: linear-gradient(0deg, rgba(0, 0, 0, 0.6) 2.96%, rgba(0, 0, 0,0.7) 100%), url("https://scrapbook.hackclub-assets.com/cdn/cloud-4q664pvib-hack-club-bot/0tyler-casey-e9a8-hhpezo-unsplash.jpg");
	  }
	`}</style>
    </p>
  </div>
)

export const EpochVT = () => (
  <div className="epoch-banner">
    <p className="post-text">
      <img
        src="https://scrapbook.hackclub-assets.com/cdn/cloud-itm512hmq-hack-club-bot/1epoch-vt-header.png"
        width="400px"
      />
      <style>{`${css}
	  .epoch-banner {
		background-image: linear-gradient(0deg, rgba(0, 0, 0, 0.6) 2.96%, rgba(0, 0, 0,0.7) 100%), url("https://scrapbook.hackclub-assets.com/cdn/cloud-nmiyxhmmn-hack-club-bot/0kevin-davison-iy_p_o1xfii-unsplash.jpg");
	  }
	`}</style>
    </p>
  </div>
)

export const EpochTX = () => (
  <div className="epoch-banner">
    <p className="post-text">
      <img
        src="https://scrapbook.hackclub-assets.com/cdn/cloud-itm512hmq-hack-club-bot/0epoch-tx-header.png"
        width="400px"
      />
      <style>{`${css}
	  .epoch-banner {
		background-image: linear-gradient(0deg, rgba(0, 0, 0, 0.6) 2.96%, rgba(0, 0, 0,0.7) 100%), url("https://scrapbook.hackclub-assets.com/cdn/cloud-cdrga84h7-hack-club-bot/0cosmic-timetraveler-c7jn_0ewvwq-unsplash.jpg");
	  }
	`}</style>
    </p>
  </div>
)
