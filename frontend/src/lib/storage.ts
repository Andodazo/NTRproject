const KEY = {
  sessionId: 'ntr.sessionId',
  scenario: 'ntr.scenario',
  // backend が返す scenarioId。バックエンド未完成でもフロントだけで画面遷移できるよう保持
  scenarioId: 'scenarioId'
} as const

export function getSessionId(): string {
  const existing = localStorage.getItem(KEY.sessionId)
  if (existing) return existing
  const id = crypto.randomUUID()
  localStorage.setItem(KEY.sessionId, id)
  return id
}

export function clearSession(): void {
  localStorage.removeItem(KEY.sessionId)
}

export type ScenarioDraft = {
  initialInvestment: number
  startYears: number
  monthlyContribution: number
}

export function saveScenarioDraft(draft: ScenarioDraft): void {
  localStorage.setItem(KEY.scenario, JSON.stringify(draft))
}

export function loadScenarioDraft(): ScenarioDraft | null {
  const raw = localStorage.getItem(KEY.scenario)
  if (!raw) return null
  try {
    return JSON.parse(raw) as ScenarioDraft
  } catch {
    return null
  }
}

export function clearScenarioDraft(): void {
  localStorage.removeItem(KEY.scenario)
}

// --- scenarioId helpers ---
export function setScenarioId(id: string): void {
  localStorage.setItem(KEY.scenarioId, id)
}

export function getScenarioId(): string | null {
  return localStorage.getItem(KEY.scenarioId)
}

export function clearScenarioId(): void {
  localStorage.removeItem(KEY.scenarioId)
}
