import { absolute, SITE } from '@/lib/site'

const ogImage = absolute(SITE.image.path)
const canonical = absolute('/')

/* Structured data: tells search engines this is a free web app and who made it. */
const jsonLd = {
  '@context': 'https://schema.org',
  '@type': 'WebApplication',
  name: SITE.name,
  url: canonical,
  description: SITE.description,
  image: ogImage,
  applicationCategory: 'UtilitiesApplication',
  operatingSystem: 'Web',
  browserRequirements: 'Requires JavaScript.',
  isAccessibleForFree: true,
  offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
  author: { '@type': 'Person', name: SITE.author.name, url: SITE.author.url },
}

/* Head tags for the home page. They live on the route, not the root, so the 404 page carries none of them. */
export const homeHead = () => ({
  meta: [
    { title: SITE.title },
    { name: 'description', content: SITE.description },
    { name: 'robots', content: 'max-image-preview:large' },
    // Open Graph: link previews on X, LinkedIn, Slack, iMessage, Discord and others.
    { property: 'og:type', content: 'website' },
    { property: 'og:site_name', content: SITE.name },
    { property: 'og:url', content: canonical },
    { property: 'og:title', content: SITE.title },
    { property: 'og:description', content: SITE.description },
    { property: 'og:image', content: ogImage },
    { property: 'og:image:type', content: 'image/png' },
    { property: 'og:image:width', content: String(SITE.image.width) },
    { property: 'og:image:height', content: String(SITE.image.height) },
    { property: 'og:image:alt', content: SITE.image.alt },
    // X reads og:* for the rest.
    { name: 'twitter:card', content: 'summary_large_image' },
    { name: 'twitter:image:alt', content: SITE.image.alt },
  ],
  links: [{ rel: 'canonical', href: canonical }],
  scripts: [{ type: 'application/ld+json', children: JSON.stringify(jsonLd) }],
})
