/* One source for the names, copy and absolute URLs that search engines and link previews read. */
export const SITE = {
  name: 'Sparrow',
  url: 'https://sparrow.rohitm.dev',
  title: 'Sparrow · AI tweet writer that sounds like you',
  description:
    'Turn half a thought or a photo into tweet drafts that sound like you on a good day. Free AI tweet writer, no sign-up, nothing posted for you.',
  /* Bump the file name when the design changes: X and LinkedIn cache previews by URL. */
  image: {
    path: '/og.png',
    width: 1200,
    height: 630,
    alt: 'Sparrow: Rough thought in. Real tweet out, in your own style.',
  },
  author: { name: 'TheRohit', url: 'https://github.com/TheRohit' },
  themeColor: { light: '#fbfaf7', dark: '#15130f' },
  /* Cloudflare Web Analytics, cookieless. The token is public: every page view sends it. */
  analyticsToken: '6ad9a2f0941e4f198233a9b1bc31185c',
} as const

export const absolute = (path: string) => new URL(path, SITE.url).href
