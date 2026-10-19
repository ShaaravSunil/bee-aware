import type { EmergencyPesticide } from './emergency.ts'

export type ChatPesticideContext = EmergencyPesticide

/** Accept identity fields only: no images, coordinates, or arbitrary analysis text. */
export function parseChatPesticide(value: unknown): ChatPesticideContext | null {
  if (value === undefined || value === null) return null
  if (typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid pesticide context.')
  const item = value as Record<string, unknown>
  const text = (key: string, limit: number, required = false) => {
    const field = item[key]
    if (typeof field !== 'string' || field.length > limit || (required && !field.trim())) throw new Error('Invalid pesticide context.')
    return field.trim()
  }
  const productName = text('productName', 500, true)
  const concentration = text('concentration', 300)
  const epaRegistrationNumber = text('epaRegistrationNumber', 128)
  const checkedAt = text('checkedAt', 64, true)
  if (Number.isNaN(Date.parse(checkedAt)) || (item.source !== 'photo' && item.source !== 'catalog')) throw new Error('Invalid pesticide context.')
  if (!Array.isArray(item.activeIngredients) || item.activeIngredients.length < 1 || item.activeIngredients.length > 20 || item.activeIngredients.some(value => typeof value !== 'string' || !value.trim() || value.length > 200)) throw new Error('Invalid pesticide context.')
  return { productName, activeIngredients: (item.activeIngredients as string[]).map(value => value.trim()), concentration, epaRegistrationNumber, checkedAt, source: item.source }
}

export function pesticideLookupQuestion(pesticide: ChatPesticideContext): string {
  const registration = pesticide.epaRegistrationNumber.trim()
  return /^\d{1,6}-\d{1,5}(?:-\d{1,6})?$/.test(registration)
    ? registration
    : [pesticide.productName, ...pesticide.activeIngredients].join(' ')
}
