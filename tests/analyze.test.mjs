import assert from 'node:assert/strict'
import test from 'node:test'
import { onRequestPost } from '../functions/api/analyze.ts'

const identification = { identified: true, product_name: 'Demo product', active_ingredients: ['imidacloprid'], concentration: '1%', epa_registration_number: '', confidence: 'high', evidence: 'Visible ingredient', visible_directions: [] }
const toxicity = { bee_risk: 'toxic', bee_summary: 'Protect bees.', human_safety: 'Read the label.', safer_practices: [], alternatives: [], evidence_note: '', label_caveat: '' }
const weather = { assessment: 'unknown', summary: 'No local weather.', factors: [], label_check: '' }
const prompts = { identification: 'Read label', toxicity: 'Explain bee safety', weather: 'Explain weather' }
const apiRequest = (extra = {}) => new Request('https://beeaware.test/api/analyze', { method: 'POST', headers: { Origin: 'https://beeaware.test', 'Content-Type': 'application/json' }, body: JSON.stringify({ imageDataUrl: 'data:image/png;base64,aA==', prompts, ...extra }) })

async function analyze(t, extra, id = identification) {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (String(url).includes('open-meteo')) return Response.json({ current: { temperature_2m: 20, time: '2026-10-14T12:00' }, hourly: {} })
    assert.equal(String(url), 'https://api.openai.com/v1/responses')
    const body = JSON.parse(options.body)
    calls.push(body)
    const value = calls.length === 1 ? id : calls.length === 2 ? toxicity : weather
    return Response.json({ status: 'completed', output: [{ content: [{ type: 'output_text', text: JSON.stringify(value) }] }] })
  })
  const response = await onRequestPost({ request: apiRequest(extra), env: { OPENAI_API_KEY: 'test-only' } })
  assert.equal(response.status, 200)
  return { result: await response.json(), calls }
}

test('model is disabled by default and never claimed in downstream requests', async t => {
  const { result, calls } = await analyze(t, {})
  assert.equal(result.model_assessment, null)
  assert.equal(calls.length, 3)
  for (const call of calls.slice(1)) assert.match(call.input, /model is disabled/)
})

test('opt-in runs real forest after identification and passes results to both LMs', async t => {
  const { result, calls } = await analyze(t, { useToxicityModel: true, location: { latitude: 37, longitude: -122 } })
  assert.equal(result.model_assessment.ingredients[0].scenarios.length, 9)
  assert.equal(result.model_assessment.ingredients[0].agreed_class, 1)
  for (const call of calls.slice(1)) {
    assert.match(call.input, /Server-calculated random forest/)
    assert.match(call.input, /"predicted_class":1/)
    assert.match(call.input, /PPDB level is unknown/)
  }
  assert.equal(result.weather_data.current.temperature_2m, 20)
})

test('unsupported ingredient still gets toxicity and weather explanations', async t => {
  const { result, calls } = await analyze(t, { useToxicityModel: true }, { ...identification, active_ingredients: ['insecticidal soap'] })
  assert.equal(result.model_assessment.status, 'unavailable')
  assert.equal(result.model_assessment.ingredients[0].scenarios, undefined)
  assert.equal(calls.length, 3)
})

test('unidentified label does not run a forest or further LM calls', async t => {
  const { result, calls } = await analyze(t, { useToxicityModel: true }, { ...identification, identified: false })
  assert.equal(result.identification.identified, false)
  assert.equal(result.toxicity, null)
  assert.equal(calls.length, 1)
})

test('rejects nonboolean model preference before external calls', async () => {
  const response = await onRequestPost({ request: apiRequest({ useToxicityModel: 'true' }), env: { OPENAI_API_KEY: 'test-only' } })
  assert.equal(response.status, 400)
})
