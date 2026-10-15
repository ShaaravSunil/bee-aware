export const MODEL_SETTING_KEY = 'beeaware-use-toxicity-model-v1'

export function readModelSetting(storage?: Pick<Storage, 'getItem'>): boolean {
  try { return (storage ?? window.localStorage).getItem(MODEL_SETTING_KEY) === 'true' } catch { return false }
}
