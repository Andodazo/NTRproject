import type { BuyOrder, Industry, ResultSummary, ScenarioInput, TimePoint } from '../types/domain'
import { getSessionId } from '../lib/storage'

const API_BASE = import.meta.env.VITE_API_BASE ?? ''
const USE_MOCK = import.meta.env.VITE_USE_MOCK === '1' || !API_BASE
const ENDPOINTS = {
  industries: '/api/industries',
  scenario: '/api/scenario',
  buy: '/api/buy',
  resultSummary: '/api/result/summary',
  resultTimeseries: '/api/result/timeseries'
} as const

class ApiError extends Error {
  status?: number
  constructor(message: string, status?: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

async function http<T>(path: string, init?: RequestInit): Promise<T> {
  const sessionId = getSessionId()
  if (USE_MOCK) throw new ApiError('MOCK_MODE', 0)
  const res = await fetch(API_BASE + path, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      'X-Session-Id': sessionId,
      ...(init?.headers ?? {})
    }
  })

  if (!res.ok) {
    const text = await res.text().catch(() => '')
    throw new ApiError(text || `HTTP ${res.status}`, res.status)
  }

  // 204
  if (res.status === 204) return undefined as T

  return (await res.json()) as T
}

// --- Public API ---

export async function fetchIndustries(): Promise<Industry[]> {
  try {
    const list = await http<Industry[]>(ENDPOINTS.industries)
    // industry_id=1（現金）は投資対象外として除外
    return list.filter(i => i.industry_id !== 1)
  } catch {
    // fallback sample
    return [
      { industry_id: 2, industry_name: 'IT・通信' },
      { industry_id: 3, industry_name: '製造' },
      { industry_id: 4, industry_name: '金融' },
      { industry_id: 5, industry_name: '小売' }
    ]
  }
}

export async function postScenario(input: ScenarioInput): Promise<void> {
  try {
    await http<void>(ENDPOINTS.scenario, {
      method: 'POST',
      body: JSON.stringify(input)
    })
  } catch {
    // API未実装でもフロントは進める
  }
}

export type ScenarioCreateResponse = {
  scenarioId: number
}

// 初期設定（シナリオ作成）。
// バックエンドがIDを返す場合はそれを採用し、未実装/204/形式違いでもフロントが落ちないようにします。
export async function createScenario(input: ScenarioInput): Promise<ScenarioCreateResponse> {
  try {
    const data = await http<any>(ENDPOINTS.scenario, {
      method: 'POST',
      body: JSON.stringify(input)
    })

    const rawId =
      data?.scenarioId ??
      data?.scenario_id ??
      data?.id ??
      data?.scenario?.id

    const scenarioId = Number(rawId)
    if (Number.isFinite(scenarioId) && scenarioId > 0) return { scenarioId }

    // IDが返ってこない場合は 1 を返す（Buy画面は sessionId 前提でも動かせる）
    return { scenarioId: 1 }
  } catch {
    // API未実装でもフロントは進める
    return { scenarioId: 1 }
  }
}

export async function postBuy(orders: BuyOrder[]): Promise<void> {
  try {
    await http<void>(ENDPOINTS.buy, {
      method: 'POST',
      body: JSON.stringify({ orders })
    })
  } catch {
    // API未実装でもフロントは進める
  }
}


// 旧UI（BuyPage）が期待する単発購入API。
// バックエンド側は X-Session-Id ヘッダでシナリオを識別する想定なので、scenarioId は受け取るだけで未使用です。
export async function buyStock(input: { scenarioId: number; industryId: number; shares: number }): Promise<void> {
  return postBuy([{ industry_id: input.industryId, shares: input.shares }])
}

export async function fetchResultSummary(): Promise<ResultSummary> {
  try {
    return await http<ResultSummary>(ENDPOINTS.resultSummary)
  } catch {
    // fallback sample
    const rows = [
      { industry_id: 2, industry_name: 'IT・通信', price: 120, shares: 15, value: 1800 },
      { industry_id: 3, industry_name: '製造', price: 90, shares: 10, value: 900 },
      { industry_id: 4, industry_name: '金融', price: 110, shares: 5, value: 550 }
    ]
    const cash = 750
    const total = rows.reduce((a, r) => a + r.value, 0) + cash
    return {
      asOf: '2026-01',
      cash,
      totalAssets: total,
      principal: 3000,
      rows
    }
  }
}

export async function fetchResultTimeseries(): Promise<TimePoint[]> {
  try {
    return await http<TimePoint[]>(ENDPOINTS.resultTimeseries)
  } catch {
    // fallback sample
    return [
      { ym: '2025-09', totalAssets: 2000, principal: 2000 },
      { ym: '2025-10', totalAssets: 2300, principal: 2200 },
      { ym: '2025-11', totalAssets: 2550, principal: 2400 },
      { ym: '2025-12', totalAssets: 2900, principal: 2600 },
      { ym: '2026-01', totalAssets: 3250, principal: 2800 }
    ]
  }
}
