import compiled from '../../models/bee-toxicity/compiled.json' with { type: 'json' }
import catalog from '../../models/bee-toxicity/catalog.json' with { type: 'json' }
import type { IngredientModelAssessment, ModelAssessment, ToxicityScenario } from '../../src/modelTypes.ts'

export const FEATURE_NAMES: readonly string[] = compiled.featureNames
const normalize = (value: string) => value.toLowerCase().trim().replace(/[\s-]+/g, '')

/** Evaluates the original forest's float32 branches and binary single-score outputs. */
export function predictFeatures(input: readonly number[]): { label: 0 | 1; toxicProbability: number } {
  if (input.length !== FEATURE_NAMES.length) throw new Error('The model requires exactly 212 features.')
  const values = Float32Array.from(input)
  if (input.some(value => typeof value !== 'number' || !Number.isFinite(value)) || values.some(value => !Number.isFinite(value))) throw new Error('Model features must be finite numbers.')
  let score = 0
  for (const root of compiled.roots) {
    let at = root
    let finished = false
    for (let visited = 0; visited < compiled.nodes.length; visited++) {
      const [feature, threshold, yes, no] = compiled.nodes[at]
      if (feature < 0) { score = Math.fround(score + threshold); finished = true; break }
      at = values[feature] <= threshold ? yes : no
    }
    if (!finished) throw new Error('The forest contains an invalid tree.')
  }
  return { label: score > .5 ? 1 : 0, toxicProbability: Math.max(0, Math.min(1, score)) }
}

export function assessIngredients(ingredients: string[]): ModelAssessment {
  const results: IngredientModelAssessment[] = [...new Set(ingredients)].map(ingredient => {
    const compound = catalog.compounds.find(item => normalize(item.name) === normalize(ingredient))
    if (!compound) return { ingredient, status: 'unsupported', reason: 'No verified molecular features are bundled for this ingredient.' }
    const base = compound.features as Record<string, number>
    const scenarios: ToxicityScenario[] = []
    for (const ppdbLevel of compiled.ppdbLevels) {
      for (const exposure of compiled.exposures) {
        const values = FEATURE_NAMES.map(name => name === 'ppdb_level' ? ppdbLevel : name.startsWith('toxicity_type_') ? Number(name === 'toxicity_type_' + exposure) : base[name])
        const prediction = predictFeatures(values)
        scenarios.push({ ppdb_level: ppdbLevel, exposure, predicted_class: prediction.label, toxic_probability: prediction.toxicProbability })
      }
    }
    const firstClass = scenarios[0].predicted_class
    const probabilities = scenarios.map(item => item.toxic_probability)
    return { ingredient, status: 'evaluated', agreed_class: scenarios.every(item => item.predicted_class === firstClass) ? firstClass : null, probability_range: [Math.min(...probabilities), Math.max(...probabilities)], scenarios, source: compound.source }
  })
  const used = results.filter(item => item.status === 'evaluated').length
  return {
    status: used === 0 ? 'unavailable' : used === results.length ? 'available' : 'partial',
    model_sha256: compiled.sha256,
    feature_count: FEATURE_NAMES.length,
    tree_count: compiled.roots.length,
    descriptor_version: catalog.rdkitVersion,
    context_note: 'Molecular descriptors are calculated from bundled PubChem structures with RDKit, not invented by the language model. CSV values are used directly without scaling. The target label is excluded. PPDB level is unknown, so each observed code (0, 1, 2) is evaluated separately, with Contact, Oral, and Other exposure scenarios. These are sensitivity scenarios, not verified inputs for this specific product. Class 1 means toxic; class 0 is the other class. Model scores are not calibrated real-world probabilities. Ingredient predictions do not classify a mixture or determine human safety or application weather.',
    ingredients: results,
  }
}
