// src/lib/api.ts
export type NewsArticle = {
  id: string
  title: string
  body: string
  category?: string
  publishedAt?: string
}

export type NewsIssue = {
  issue: {
    paperName: string
    editionDate: string
    category: string
  }
  articles: NewsArticle[]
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
  // 必要なら拡張
}

export type Industry = {
  industryId: number
  industryName: string
}

export type BuyRequest = {
  scenarioId: number
  industryId: number
  shares: number
  ym: string // "YYYYMM" など（あなたの仕様に合わせて）
}

export type BuyResponse = {
  ok: boolean
  totalAsset?: number
  cash?: number
}

const API_BASE =
  (import.meta as any).env?.VITE_API_BASE_URL?.toString()?.replace(/\/$/, "") ??
  "http://localhost:3000"

async function fetchJson<T>(path: string, init?: RequestInit): Promise<T> {
  const url = `${API_BASE}${path.startsWith("/") ? "" : "/"}${path}`
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
    ...init
  })
  if (!res.ok) {
    const text = await res.text().catch(() => "")
    throw new Error(`API ${res.status}: ${text}`)
  }
  return (await res.json()) as T
}

// --------------------
// exports（ページが要求してる名前を必ず用意）
// --------------------

// SetupPage が import している想定
export async function createScenario(req: ScenarioCreateRequest): Promise<ScenarioCreateResponse> {
  try {
    // ※ エンドポイントはあなたの Advance に合わせて必要なら変更
    return await fetchJson<ScenarioCreateResponse>("/api/scenario/create", {
      method: "POST",
      body: JSON.stringify(req)
    })
  } catch {
    // モック
    return { scenarioId: 1 }
  }
}

export async function getIndustries(): Promise<Industry[]> {
  try {
    return await fetchJson<Industry[]>("/api/industry/list", { method: "GET" })
  } catch {
    return [
      { industryId: 2, industryName: "小売" },
      { industryId: 3, industryName: "IT・通信" },
      { industryId: 4, industryName: "自動車" }
    ]
  }
}

// BuyPage が import している想定
export async function buyStock(req: BuyRequest): Promise<BuyResponse> {
  try {
    return await fetchJson<BuyResponse>("/api/order/buy", {
      method: "POST",
      body: JSON.stringify(req)
    })
  } catch {
    return { ok: true, totalAsset: 4000, cash: 4000 }
  }
}

// ResultPage が import している想定
export async function getResultSummary(scenarioId: number): Promise<ResultSummary> {
  try {
    return await fetchJson<ResultSummary>(`/api/result/summary?scenarioId=${scenarioId}`, { method: "GET" })
  } catch {
    return { totalAsset: 4000, cash: 4000, holdingsValue: 0 }
  }
}

// 月次ニュース（新聞）
// ※ 仕様の「news_generate」相当。返却は NewsIssue 形式に寄せる。
export async function getMonthlyNews(params: {
  scenarioId: number
  ym: string
  industryId: number
}): Promise<NewsIssue> {
  try {
    return await fetchJson<NewsIssue>("/api/news/generate", {
      method: "POST",
      body: JSON.stringify(params)
    })
  } catch {
    // 8記事モック（UI確認用）
    const baseTitle = params.industryId === 2 ? "小売" : "業界"
    return {
      issue: {
        paperName: "NTR TIMES",
        editionDate: params.ym,
        category: baseTitle
      },
      articles: Array.from({ length: 8 }).map((_, i) => ({
        id: `m-${i + 1}`,
        title:
          i === 0
            ? "国内株は堅調、企業業績と海外資金流入が下支え"
            : `${baseTitle}関連の話題 ${i + 1}`,
        body:
          i === 0
            ? "市場では企業業績の改善や海外投資家の買いが継続しているとの見方が広がっています。一方、金利動向や為替の変動が短期的なリスク要因として意識されています。"
            : "短い本文サンプルです。後でバックエンド（Gemini/ニュース取得）から本文を受け取って表示する想定です。"
      }))
    }
  }
}
