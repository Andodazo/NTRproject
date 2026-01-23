// src/lib/api.ts

// --------------------
// Types
// --------------------
export type NewsIssue = {
  paperName: string
  edition: string
  publisher: string
  publishDate: string // YYYY-MM-DD
  weekdayJa: string
}

export type NewsArticle = {
  id: string
  category?: string
  labelJa?: string
  importance?: number
  headline: string
  body: string
  image?: {
    slot: number
    contentType: string
    base64: string
    alt?: string
  }
}

export type NewsGenerateRequest = {
  scenarioId: number
  ym: string // "YYYY-MM" など
  industryId: string | number
}

export type NewsGenerateResponse = {
  issue: NewsIssue
  articles: NewsArticle[]
  comment?: {
    text: string
    relatedArticleIds?: string[]
  }
}

export type ScenarioCreateRequest = {
  initialInvestment: number
  startYear: number
  monthlySaving: number
}

export type ScenarioCreateResponse = {
  scenarioId: number
}

export type ResultSummary = {
  totalAsset: number
  cash: number
  holdingsValue: number
}

export type Industry = {
  industryId: number
  industryName: string
}

export type BuyRequest = {
  scenarioId: number
  industryId: number
  shares: number
  ym: string
}

export type BuyResponse = {
  ok: boolean
  totalAsset?: number
  cash?: number
}

// --------------------
// Fetch helper
// --------------------
// デフォルトは ""（= /api/... を同一オリジンで叩く）
// 直叩きしたい人は VITE_API_BASE_URL=http://localhost:3000 を設定すればOK
const API_BASE =
  (import.meta as any).env?.VITE_API_BASE_URL?.toString()?.replace(/\/$/, "") ?? ""

function buildUrl(path: string) {
  const p = path.startsWith("/") ? path : `/${path}`
  return API_BASE ? `${API_BASE}${p}` : p
}

async function fetchJson<T>(path: string, init?: RequestInit): Promise<T> {
  const url = buildUrl(path)
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
    ...init,
  })

  if (!res.ok) {
    const text = await res.text().catch(() => "")
    throw new Error(text || `API ${res.status}`)
  }
  return (await res.json()) as T
}

// --------------------
// Exports (pages expect these names)
// --------------------
export async function createScenario(req: ScenarioCreateRequest): Promise<ScenarioCreateResponse> {
  try {
    return await fetchJson<ScenarioCreateResponse>("/api/scenario/create", {
      method: "POST",
      body: JSON.stringify(req),
    })
  } catch {
    // backend未実装でもUIが止まらないようにモック
    return { scenarioId: 1 }
  }
}

export async function getResultSummary(scenarioId: number): Promise<ResultSummary> {
  try {
    return await fetchJson<ResultSummary>(`/api/result/summary?scenarioId=${scenarioId}`, {
      method: "GET",
    })
  } catch {
    return { totalAsset: 4000, cash: 4000, holdingsValue: 0 }
  }
}

export async function getIndustries(): Promise<Industry[]> {
  try {
    return await fetchJson<Industry[]>("/api/industry/list", { method: "GET" })
  } catch {
    return [
      { industryId: 2, industryName: "情報・通信業" },
      { industryId: 3, industryName: "食料品" },
      { industryId: 4, industryName: "不動産業" },
      { industryId: 5, industryName: "小売業" },
      { industryId: 6, industryName: "石油・石炭製品" }
    ]
  }
}

export async function buyStock(req: BuyRequest): Promise<BuyResponse> {
  try {
    return await fetchJson<BuyResponse>("/api/order/buy", {
      method: "POST",
      body: JSON.stringify(req),
    })
  } catch {
    return { ok: true, totalAsset: 4000, cash: 4000 }
  }
}

// ★ BuyPage が import してる名前
export async function newsGenerate(params: NewsGenerateRequest): Promise<NewsGenerateResponse> {
  try {
    return await fetchJson<NewsGenerateResponse>("/api/news/generate", {
      method: "POST",
      body: JSON.stringify(params),
    })
  } catch {
    // 8記事モック（UI確認用）
    const base = typeof params.industryId === "string" ? params.industryId : "業界"
    const mk = (i: number): NewsArticle => ({
      id: `m-${i}`,
      category: "sample",
      labelJa: "サンプル",
      importance: 1,
      headline: i === 1 ? "国内株は堅調、企業業績と海外資金流入が下支え" : `サンプル見出し ${i}`,
      body:
        i === 1
          ? "市場では企業業績の改善や海外投資家の買いが継続しているとの見方が広がっています。一方、金利動向や為替の変動が短期的なリスク要因として意識されています。"
          : `テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本テキスト見本`,
    })

    return {
      issue: {
        paperName: "日本経済新聞 (架空)",
        edition: "朝刊",
        publisher: "日本経済新聞社",
        publishDate: "2023-06-01",
        weekdayJa: "木曜",
      },
      articles: Array.from({ length: 8 }, (_, idx) => mk(idx + 1)),
      comment: { text: "（ニュース内容に紐づけた相場解説文が入る）" },
    }
  }
}