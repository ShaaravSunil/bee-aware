export type ToxicityScenario = {
  ppdb_level: number
  exposure: string
  predicted_class: 0 | 1
  toxic_probability: number
}

export type IngredientModelAssessment = {
  ingredient: string
  status: 'evaluated' | 'unsupported'
  reason?: string
  agreed_class?: 0 | 1 | null
  probability_range?: [number, number]
  scenarios?: ToxicityScenario[]
  source?: string
}

export type ModelAssessment = {
  status: 'available' | 'partial' | 'unavailable'
  model_sha256: string
  feature_count: number
  tree_count: number
  descriptor_version: string
  context_note: string
  ingredients: IngredientModelAssessment[]
}
