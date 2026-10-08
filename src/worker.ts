import { onRequestPost as analyze } from '../functions/api/analyze'
import { onRequestPost as chat } from '../functions/api/chat'

interface Env {
  OPENAI_API_KEY?: string
  ASSETS: { fetch(request: Request): Promise<Response> }
}

const json = (message: string, status = 404) => new Response(JSON.stringify({ error: message }), {
  status,
  headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
})

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)
    if (url.pathname === '/api/analyze' || url.pathname === '/api/chat') {
      if (request.method !== 'POST') return json('Use POST for this endpoint.', 405)
      return url.pathname === '/api/analyze'
        ? analyze({ request, env })
        : chat({ request, env })
    }
    if (url.pathname.startsWith('/api/')) return json('API route not found.')
    return env.ASSETS.fetch(request)
  },
}
