import { createRootRoute, HeadContent, Scripts } from '@tanstack/react-router'

import { SITE } from '@/lib/site'
import { themeScript } from '@/lib/theme'
import appCss from '../styles.css?url'

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { name: 'color-scheme', content: 'light dark' },
    ],
    links: [
      { rel: 'preload', href: '/fonts/Allo-latin.woff2', as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' },
      { rel: 'stylesheet', href: appCss },
      { rel: 'icon', href: '/icon.svg', type: 'image/svg+xml' },
      { rel: 'icon', href: '/favicon-32.png', type: 'image/png', sizes: '32x32' },
      { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
    ],
  }),
  shellComponent: RootDocument,
  notFoundComponent: NotFound,
})

function RootDocument({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* biome-ignore lint/security/noDangerouslySetInnerHtml: sets the theme class before paint to avoid a flash. */}
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        {/* Here, not in head(): HeadContent keeps one meta per name, and theme-color needs two. */}
        <meta name="theme-color" content={SITE.themeColor.light} media="(prefers-color-scheme: light)" />
        <meta name="theme-color" content={SITE.themeColor.dark} media="(prefers-color-scheme: dark)" />
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
        {import.meta.env.PROD && (
          <script
            defer
            src="https://static.cloudflareinsights.com/beacon.min.js"
            data-cf-beacon={JSON.stringify({ token: SITE.analyticsToken })}
          />
        )}
      </body>
    </html>
  )
}

/* Unknown paths answer 404 and stay out of the index, so they never count as duplicates of the home page. */
function NotFound() {
  return (
    <main className="kl-app kl-404">
      <title>{`Page not found · ${SITE.name}`}</title>
      <meta name="robots" content="noindex" />
      <h1>Nothing here.</h1>
      <p>
        <a href="/">Back to Sparrow</a>
      </p>
    </main>
  )
}
