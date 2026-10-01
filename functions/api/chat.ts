interface Env {
  OPENAI_API_KEY?: string
}

interface ChatMessage {
  role: 'user' | 'assistant'
  content: string
}

const allowedModels = new Set(['gpt-6-luna', 'gpt-6.1-sol', 'gpt-6-astra'])
const instructions = `You are the Bee Chemistry assistant, a friendly educational helper about honey bees, pollinator health, and pesticide labels. Explain uncertainty plainly. Never claim that a pesticide is safe to use based only on an active ingredient or this app's catalog. Direct users to the exact current EPA-registered product label for restrictions and use directions. Do not diagnose, treat, or give emergency medical advice; for suspected exposure direct users to call 911 for severe symptoms or Poison Control at 1-800-222-1222 in the United States. You may answer other general questions, but do not present yourself as a regulator, agronomist, doctor, or substitute for qualified help.`

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  })
}

export async function onRequestPost(context: { request: Request; env: Env }): Promise<Response> {
  const { request, env } = context
  const origin = request.headers.get('Origin')
  let sameOrigin = false
  try { sameOrigin = Boolean(origin && new URL(origin).origin === new URL(request.url).origin) } catch { sameOrigin = false }
  if (!sameOrigin) {
    return json({ error: 'This chat endpoint only accepts requests from this site.' }, 403)
  }
  if (!request.headers.get('Content-Type')?.toLowerCase().startsWith('application/json')) {
    return json({ error: 'Send chat requests as JSON.' }, 415)
  }
  if (!env.OPENAI_API_KEY) return json({ error: 'The chat service is not configured yet. Add the OPENAI_API_KEY secret in Cloudflare Pages settings.' }, 503)

  let body: { model?: unknown; messages?: unknown }
  try {
    const raw = await request.text()
    if (raw.length > 80_000) return json({ error: 'This conversation is too large. Start a new chat and try again.' }, 413)
    body = JSON.parse(raw) as { model?: unknown; messages?: unknown }
  } catch {
    return json({ error: 'The chat request was not valid JSON.' }, 400)
  }

  const model = typeof body.model === 'string' ? body.model : ''
  if (!allowedModels.has(model)) return json({ error: 'Choose one of the available models in the list.' }, 400)
  if (!Array.isArray(body.messages) || body.messages.length < 1 || body.messages.length > 16) {
    return json({ error: 'A chat can include up to 16 messages. Start a new chat to continue.' }, 400)
  }
  const messages: ChatMessage[] = []
  for (const message of body.messages) {
    if (!message || typeof message !== 'object') return json({ error: 'A message in this chat is invalid.' }, 400)
    const item = message as { role?: unknown; content?: unknown }
    if ((item.role !== 'user' && item.role !== 'assistant') || typeof item.content !== 'string' || !item.content.trim() || item.content.length > 4000) {
      return json({ error: 'Messages must contain text no longer than 4,000 characters.' }, 400)
    }
    messages.push({ role: item.role, content: item.content.trim() })
  }
  if (messages[0].role !== 'user' || messages[messages.length - 1].role !== 'user') {
    return json({ error: 'Send a new user message to continue this conversation.' }, 400)
  }

  try {
    const upstream = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.OPENAI_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        instructions,
        input: messages,
        max_output_tokens: 700,
        store: false,
      }),
    })
    if (!upstream.ok) {
      if (upstream.status === 401) return json({ error: 'Cloudflare could not authenticate with OpenAI. Check the OPENAI_API_KEY secret.' }, 502)
      if (upstream.status === 429) return json({ error: 'The OpenAI service is rate limited or out of available quota. Try again later.' }, 429)
      if (upstream.status === 400) return json({ error: 'OpenAI could not process this request. Try another model or start a new chat.' }, 400)
      return json({ error: 'The OpenAI service is temporarily unavailable. Please try again.' }, 502)
    }
    const result = await upstream.json() as { output?: Array<{ content?: Array<{ type?: string; text?: string }> }> }
    const reply = result.output?.flatMap((item) => item.content ?? []).filter((part) => part.type === 'output_text').map((part) => part.text ?? '').join('').trim()
    if (!reply) return json({ error: 'OpenAI returned no text for this request. Please try again.' }, 502)
    return json({ reply })
  } catch {
    return json({ error: 'The chat service could not reach OpenAI. Check your connection and try again.' }, 502)
  }
}
