// src/lib/storage.ts
const KEY_SCENARIO_ID = "ntr:scenarioId"
const KEY_CURRENT_YM = "ntr:currentYm"

export function setScenarioId(id: number) {
  localStorage.setItem(KEY_SCENARIO_ID, String(id))
}

export function getScenarioId(): number {
  const v = localStorage.getItem(KEY_SCENARIO_ID)
  return v ? Number(v) : 0
}

export function setCurrentYm(ym: number) {
  localStorage.setItem(KEY_CURRENT_YM, String(ym))
}

export function getCurrentYm(): number {
  const v = localStorage.getItem(KEY_CURRENT_YM)
  return v ? Number(v) : 0
}
