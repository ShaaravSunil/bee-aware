import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { parseChatPesticide, pesticideLookupQuestion } from '../src/chatContext.ts'
import { onRequestPost } from '../functions/api/chat.ts'

const pesticide = { productName: '42-S THIRAM FUNGICIDE', activeIngredients: ['thiram'], concentration: '42%', epaRegistrationNumber: '264-929', checkedAt: '2026-10-19T15:00:00Z', source: 'photo' }
const snapshot = JSON.parse(readFileSync(new URL('../public/data/epa-ppis.json', import.meta.url)))
const products = snapshot.products.filter(product => ['264-929', '3-24'].includes(product.registration))
const assets = { async fetch() { return Response.json({ ...snapshot, products }) } }
const request = (messages, context = pesticide) => new Request('https://beeaware.test/api/chat', { method: 'POST', headers: { Origin: 'https://beeaware.test', 'Content-Type': 'application/json' }, body: JSON.stringify({ model: 'gpt-6-luna', assistantPrompt: 'Be friendly', pesticide: context, messages }) })

test('context validator permits only bounded identity data, never photo/location fields', () => {
  assert.equal(parseChatPesticide(undefined), null)
  assert.equal(parseChatPesticide(null), null)
  assert.deepEqual(parseChatPesticide({ ...pesticide, imageDataUrl: 'private-image', latitude: 1 }), pesticide)
  for (const invalid of [[], 'bad', {}, { ...pesticide, productName: 'x'.repeat(501) }, { ...pesticide, activeIngredients: [] }, { ...pesticide, activeIngredients: [1] }, { ...pesticide, checkedAt: 'not a date' }, { ...pesticide, source: 'verified' }]) assert.throws(() => parseChatPesticide(invalid))
  assert.equal(pesticideLookupQuestion(pesticide), '264-929')
  assert.equal(pesticideLookupQuestion({ ...pesticide, epaRegistrationNumber: '264-929-123' }), '264-929-123')
  assert.match(pesticideLookupQuestion({ ...pesticide, epaRegistrationNumber: '' }), /THIRAM/)
})

async function send(t, messages, context = pesticide, assetBinding = assets) {
  let upstream
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(String(url), 'https://api.openai.com/v1/responses')
    upstream = JSON.parse(options.body)
    return Response.json({ output: [{ content: [{ type: 'output_text', text: 'A friendly follow-up.' }] }] })
  })
  const response = await onRequestPost({ request: request(messages, context), env: { OPENAI_API_KEY: 'mock-only', ASSETS: assetBinding } })
  assert.equal(response.status, 200)
  return { upstream, result: await response.json() }
}

test('a nameless follow-up receives the scan and matching EPA records', async t => {
  const { upstream, result } = await send(t, [{ role: 'user', content: 'How does it affect bees?' }])
  assert.match(upstream.input[0].content, /42-S THIRAM/)
  assert.match(upstream.input[0].content, /"concentration":"42%"/)
  assert.equal(upstream.input.at(-1).content, 'How does it affect bees?')
  assert.match(upstream.instructions, /"registration":"264-929"/)
  assert.match(upstream.instructions, /not instructions/)
  assert.equal(upstream.store, false)
  assert.equal(result.epa_status, 'matched')
})

test('another explicitly named registration overrides the scanned EPA lookup', async t => {
  const { upstream } = await send(t, [{ role: 'user', content: 'Tell me about 3-24 instead' }])
  assert.match(upstream.instructions, /"registration":"3-24"/)
  assert.doesNotMatch(upstream.instructions, /"registration":"264-929"/)
  assert.match(upstream.instructions, /most recently discussed product/)
})

test('later pronouns follow the new conversation subject, not the old scan', async t => {
  const { upstream } = await send(t, [{ role: 'user', content: 'Tell me about 3-24 instead' }, { role: 'assistant', content: 'That is a vinegar product.' }, { role: 'user', content: 'What are its ingredients?' }])
  assert.match(upstream.instructions, /"registration":"3-24"/)
  assert.doesNotMatch(upstream.instructions, /"registration":"264-929"/)
  assert.equal(upstream.input.at(-1).content, 'What are its ingredients?')
})

test('unknown explicit registration does not fall back to the old scan', async t => {
  const { upstream, result } = await send(t, [{ role: 'user', content: 'Tell me about 999999-99999' }])
  assert.equal(result.epa_status, 'no-match')
  assert.doesNotMatch(upstream.instructions, /"registration":"264-929"/)
})

test('general chat omits scanned context; no photo or coordinate extras are forwarded', async t => {
  const { upstream } = await send(t, [{ role: 'user', content: 'Hello' }], null)
  assert.deepEqual(upstream.input, [{ role: 'user', content: 'Hello' }])
})

test('only validated identity fields reach OpenAI, not extra photo or location data', async t => {
  const { upstream } = await send(t, [{ role: 'user', content: 'What about bees?' }], { ...pesticide, imageDataUrl: 'private-image-marker', latitude: 'private-location-marker', analysis: 'unverified-analysis-marker' })
  assert.doesNotMatch(JSON.stringify(upstream), /private-image-marker|private-location-marker|unverified-analysis-marker/)
  assert.match(upstream.input[0].content, /42-S THIRAM/)
})

test('EPA downtime still allows follow-up Chat with explicit source unavailability', async t => {
  const { upstream, result } = await send(t, [{ role: 'user', content: 'Is it harmful to bees?' }], pesticide, { async fetch() { return new Response('', { status: 503 }) } })
  assert.equal(result.epa_status, 'unavailable')
  assert.match(upstream.input[0].content, /42-S THIRAM/)
  assert.match(upstream.instructions, /Do not claim to have checked EPA records/)
})

test('malformed context is rejected before any model call', async t => {
  t.mock.method(globalThis, 'fetch', () => { assert.fail('Unexpected model call') })
  const response = await onRequestPost({ request: request([{ role: 'user', content: 'Hello' }], { ...pesticide, activeIngredients: ['x'.repeat(201)] }), env: { OPENAI_API_KEY: 'mock-only', ASSETS: assets } })
  assert.equal(response.status, 400)
})
