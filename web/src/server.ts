import handler from '@tanstack/react-start/server-entry'
import { routeAgentRequest } from 'agents'

export { Quota } from './agents/quota'
export { TweetAgent } from './agents/tweet-agent'

const IMAGE_PATH = /^\/img\/([\w-]{1,64})\/([\w-]{1,64}\.(?:png|jpg|webp|gif))$/

export default {
  async fetch(request: Request, env: Env) {
    const { pathname } = new URL(request.url)
    // Quota is internal: only the writing agent is reachable from outside.
    if (pathname.startsWith('/agents/') && !pathname.startsWith('/agents/tweet-agent/')) {
      return new Response('Not found', { status: 404 })
    }
    const agentResponse = await routeAgentRequest(request, env)
    if (agentResponse) return agentResponse

    const match = pathname.match(IMAGE_PATH)
    if (match && request.method === 'GET') {
      const photo = await env.TweetAgent.getByName(match[1]).getPhoto(`${match[1]}/${match[2]}`)
      if (!photo) return new Response('Not found', { status: 404 })
      return new Response(photo.bytes, {
        headers: {
          'content-type': photo.mime,
          'cache-control': 'private, max-age=31536000, immutable',
          // Private user photos: never in search results, even if a link leaks.
          'x-robots-tag': 'noindex, noimageindex',
          'x-content-type-options': 'nosniff',
          'content-security-policy': "default-src 'none'; sandbox",
        },
      })
    }

    return handler.fetch(request)
  },
} satisfies ExportedHandler<Env>
