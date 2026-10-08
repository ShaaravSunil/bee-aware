import { CheckRecord, PesticideRecord, pesticides } from './data'

export const EMERGENCY_CONTEXT_KEY = 'bee-chemistry-emergency-pesticide-v1'

export type EmergencyPesticide = {
  productName: string
  activeIngredients: string[]
  concentration: string
  epaRegistrationNumber: string
  checkedAt: string
  source: 'photo' | 'catalog'
}

export function catalogEmergencyPesticide(pesticide: PesticideRecord, checkedAt = new Date().toISOString()): EmergencyPesticide {
  return { productName: pesticide.name, activeIngredients: [pesticide.name], concentration: '', epaRegistrationNumber: '', checkedAt, source: 'catalog' }
}

export function readEmergencyPesticide(history: CheckRecord[]): EmergencyPesticide | null {
  try {
    const raw = window.localStorage.getItem(EMERGENCY_CONTEXT_KEY)
    if (raw !== null) {
      const value = JSON.parse(raw) as Partial<EmergencyPesticide> | null
      if (value === null) return null
      if (typeof value?.productName === 'string' && value.productName.trim()
        && Array.isArray(value.activeIngredients) && value.activeIngredients.length > 0 && value.activeIngredients.every((item) => typeof item === 'string' && item.trim())
        && typeof value.concentration === 'string' && typeof value.epaRegistrationNumber === 'string'
        && typeof value.checkedAt === 'string' && !Number.isNaN(Date.parse(value.checkedAt))
        && (value.source === 'photo' || value.source === 'catalog')) return value as EmergencyPesticide
    }
  } catch { /* Keep emergency help available even if browser storage is unavailable. */ }
  const recent = history[0]
  const found = pesticides.find((item) => item.id === recent?.pesticideId)
  return found ? catalogEmergencyPesticide(found, recent.createdAt) : null
}

export function rememberEmergencyPesticide(value: EmergencyPesticide | null): void {
  try { window.localStorage.setItem(EMERGENCY_CONTEXT_KEY, JSON.stringify(value)) } catch { /* Current-session state still works. */ }
}

export function emergencyIngredientGuides(context: EmergencyPesticide): PesticideRecord[] {
  const normalize = (value: string) => value.toLowerCase().replace(/\([^)]*\)/g, '').replace(/[^a-z0-9]/g, '')
  const ingredients = context.activeIngredients.map(normalize)
  const ambiguousAliases = new Set(['pyrethroid', 'neonicotinoid'])
  return pesticides.filter((record) => ingredients.includes(normalize(record.name))
    || record.aliases.some((alias) => !ambiguousAliases.has(alias.toLowerCase()) && ingredients.includes(normalize(alias))))
}
