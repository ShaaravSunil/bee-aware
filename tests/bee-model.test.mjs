import assert from 'node:assert/strict'
import test from 'node:test'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import fixture from './fixtures/bee-model.json' with { type: 'json' }
import { assessIngredients, FEATURE_NAMES, predictFeatures } from '../functions/_lib/bee-model.ts'
import { readModelSetting } from '../src/modelSettings.ts'

test('forest matches native ONNX on every supplied and threshold-edge vector', () => {
  assert.equal(createHash('sha256').update(readFileSync(new URL('../models/bee-toxicity/model.onnx', import.meta.url))).digest('hex'), fixture.sha256)
  assert.equal(FEATURE_NAMES.length, 212)
  assert.equal(FEATURE_NAMES.includes('label'), false)
  assert.equal(fixture.cases.length, 247)
  for (const item of fixture.cases) {
    const actual = predictFeatures(item.input)
    assert.equal(actual.label, item.label)
    assert.ok(Math.abs(actual.toxicProbability - item.toxicProbability) < 3e-6)
  }
})

test('rejects missing, extra and nonfinite model features', () => {
  assert.throws(() => predictFeatures([]))
  assert.throws(() => predictFeatures([...fixture.cases[0].input, 1]))
  for (const value of [NaN, Infinity, 1e100, '1']) {
    const input = [...fixture.cases[0].input]; input[0] = value
    assert.throws(() => predictFeatures(input))
  }
})

test('runs all unknown-code and exposure combinations without guessing inputs', () => {
  const result = assessIngredients(['Imidacloprid'])
  assert.equal(result.status, 'available')
  const item = result.ingredients[0]
  assert.equal(item.scenarios.length, 9)
  assert.deepEqual([...new Set(item.scenarios.map(x => x.ppdb_level))], [0, 1, 2])
  assert.deepEqual([...new Set(item.scenarios.map(x => x.exposure))], ['Contact', 'Oral', 'Other'])
  assert.equal(item.agreed_class, 1)
  assert.match(item.source, /^https:\/\/pubchem.ncbi.nlm.nih.gov\//)
})

test('no invented descriptors or brand/salt/mixture aliases', () => {
  const result = assessIngredients(['glyphosate', 'Bt', 'insecticidal soap', 'Merit', 'glyphosate isopropylamine salt'])
  assert.equal(result.status, 'partial')
  for (const item of result.ingredients.slice(1)) {
    assert.equal(item.status, 'unsupported')
    assert.equal(item.scenarios, undefined)
  }
  assert.equal(assessIngredients(['not a compound']).status, 'unavailable')
})

test('Profile preference defaults off for missing, corrupt or unavailable storage', () => {
  for (const saved of [null, 'false', '', 'TRUE', '{}', '1']) assert.equal(readModelSetting({ getItem: () => saved }), false)
  assert.equal(readModelSetting({ getItem: () => 'true' }), true)
  assert.equal(readModelSetting({ getItem() { throw new Error('blocked') } }), false)
  assert.equal(readModelSetting(), false) // No window in server/test environment.
})
