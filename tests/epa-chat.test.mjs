import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { epaChatContext, indexSnapshot, searchPpis } from '../functions/_lib/epa-ppis.ts'
import { onRequestPost } from '../functions/api/chat.ts'

const snapshot = JSON.parse(readFileSync(new URL('../public/data/epa-ppis.json', import.meta.url)))
const index = indexSnapshot(snapshot)
const assets = { async fetch(request) { assert.equal(new URL(request.url).pathname, '/data/epa-ppis.json'); return Response.json(snapshot) } }
const request = new Request('https://beeaware.test/api/chat')

test('EPA snapshot contains real active products, ingredients, aliases, provenance', () => {
  assert.ok(snapshot.products.length >= 10000)
  assert.match(snapshot.snapshotDate, /^\d{4}-\d{2}-\d{2}$/)
  assert.match(snapshot.tables.formula.date, /^\d{4}-\d{2}-\d{2}$/)
  assert.match(snapshot.archiveSha256, /^[a-f0-9]{64}$/)
  assert.ok(snapshot.products.some(product => product.aliases.length))
  for (const product of snapshot.products) for (const [code, percent] of product.ingredients) {
    assert.match(code, /^\d{6}$/)
    assert.ok(percent === null || percent >= 0 && percent <= 100)
  }
})

test('registration lookup returns exact official product and formulation', () => {
  const match = searchPpis(index, 'Tell me about EPA 000264-00929')
  assert.equal(match.totalMatches, 1)
  assert.equal(match.records[0].product_name, '42-S THIRAM FUNGICIDE')
  assert.deepEqual(match.records[0].ingredients, [{ epa_pc_code: '079801', name: 'Thiram', percent: 42 }])
  assert.equal(searchPpis(index, '264-929-123').totalMatches, 0)
})

test('ingredient and product-name searches are examples, with no generic false matches', () => {
  const ingredient = searchPpis(index, 'What is imidacloprid?')
  assert.ok(ingredient.totalMatches > 4)
  assert.equal(ingredient.records.length, 4)
  assert.ok(ingredient.records.every(record => record.ingredients.some(item => item.name === 'Imidacloprid')))
  const product = searchPpis(index, 'Tell me about Roundup')
  assert.ok(product.records.length)
  assert.ok(product.records.every(record => record.matched_by !== 'ingredient'))
  assert.equal(searchPpis(index, 'How can I protect bees in my garden?').totalMatches, 0)
  assert.equal(searchPpis(index, 'Unknown xylophone123').totalMatches, 0)
})

test('retrieval preserves scope/date, links sources, and never treats registration as bee safety', async () => {
  const result = await epaChatContext(request, assets, '264-929')
  assert.equal(result.status, 'matched')
  assert.equal(result.sources.length, 2)
  assert.match(result.context, /NOT a live lookup/)
  assert.match(result.context, /Do not infer bee toxicity/)
  assert.match(result.context, /No match does not mean unregistered/)
  assert.ok(result.context.includes(snapshot.snapshotDate))
  const missing = await epaChatContext(request, assets, '999999-99999')
  assert.equal(missing.status, 'no-match')
  assert.deepEqual(missing.sources, [])
})

test('failed data load is explicit, and a later request can retry', async () => {
  let failed = true
  const retryAssets = { async fetch() { return failed ? new Response('', { status: 503 }) : Response.json(snapshot) } }
  const first = await epaChatContext(request, retryAssets, '264-929')
  assert.equal(first.status, 'unavailable')
  assert.match(first.context, /Do not claim to have checked/)
  failed = false
  assert.equal((await epaChatContext(request, retryAssets, '264-929')).status, 'matched')
})

test('Chat sends actual EPA records to the LM and returns source metadata', async t => {
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(String(url), 'https://api.openai.com/v1/responses')
    const body = JSON.parse(options.body)
    assert.match(body.instructions, /42-S THIRAM FUNGICIDE/)
    assert.match(body.instructions, /"percent":42/)
    assert.equal(body.store, false)
    return Response.json({ output: [{ content: [{ type: 'output_text', text: '**Thiram** product information.' }] }] })
  })
  const response = await onRequestPost({ request: new Request('https://beeaware.test/api/chat', { method: 'POST', headers: { Origin: 'https://beeaware.test', 'Content-Type': 'application/json' }, body: JSON.stringify({ model: 'gpt-6-luna', assistantPrompt: 'Be friendly', messages: [{ role: 'user', content: '264-929' }] }) }), env: { OPENAI_API_KEY: 'test-only', ASSETS: assets } })
  const result = await response.json()
  assert.equal(response.status, 200)
  assert.equal(result.epa_status, 'matched')
  assert.equal(result.sources.length, 2)
  assert.match(result.reply, /Thiram/)
})
