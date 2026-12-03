import handler from '@tanstack/react-start/server-entry'
import { routeAgentRequest } from 'agents'

export { TweetAgent } from './agents/tweet-agent'

const IMAGE_PATH = /^\/img\/([\w-]+\/[\w-]+\.(?:png|jpg|webp|gif|img))$/

export default {
  async fetch(request: Request, env: Env) {
    const agentResponse = await routeAgentRequest(request, env)
    if (agentResponse) return agentResponse

    const match = new URL(request.url).pathname.match(IMAGE_PATH)
    if (match && request.method === 'GET') {
      const object = await env.IMAGES.get(match[1])
      if (!object) return new Response('Not found', { status: 404 })
      return new Response(object.body, {
        headers: {
          'content-type': object.httpMetadata?.contentType ?? 'application/octet-stream',
          'cache-control': 'private, max-age=31536000, immutable',
        },
      })
    }

    return handler.fetch(request)
  },
} satisfies ExportedHandler<Env>
