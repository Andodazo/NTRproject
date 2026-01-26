// src/lib/storage.ts
const KEY_SCENARIO_ID = "ntr_scenarioId"
const KEY_CURRENT_YM = "ntr_currentYm" // "YYYY-MM"
const KEY_NEXT_YM = "ntr_nextYm"       // "YYYY-MM"（購入後にセット、Resultの次へで current に反映）

export function setScenarioId(id: number) {
  localStorage.setItem(KEY_SCENARIO_ID, String(id))
}

export function getScenarioId(): number {
  const v = localStorage.getItem(KEY_SCENARIO_ID)
  const n = v ? Number(v) : 0
  return Number.isFinite(n) ? n : 0
}

export function setCurrentYm(ym: string) {
  const d = String(ym).replace(/[^\d]/g, "")
  if (d.length === 6) {
    const y = d.slice(0, 4)
    const m = d.slice(4, 6)
    localStorage.setItem(KEY_CURRENT_YM, `${y}-${m}`)
    return
  }
  localStorage.setItem(KEY_CURRENT_YM, String(ym))
}

export function getCurrentYm(): string {
  return localStorage.getItem(KEY_CURRENT_YM) || ""
}

export function setNextYm(ym: string) {
  const d = String(ym).replace(/[^\d]/g, "")
  if (d.length === 6) {
    const y = d.slice(0, 4)
    const m = d.slice(4, 6)
    localStorage.setItem(KEY_NEXT_YM, `${y}-${m}`)
    return
  }
  localStorage.setItem(KEY_NEXT_YM, String(ym))
}

export function getNextYm(): string {
  return localStorage.getItem(KEY_NEXT_YM) || ""
}

export function clearNextYm() {
  localStorage.removeItem(KEY_NEXT_YM)
}
