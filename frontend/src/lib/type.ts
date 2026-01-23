// src/lib/types.ts

// ---- Envelope（バックが ok/data 形式でも生データでもどっちでもOKにする想定）----
export type AdvanceEnvelope<T> =
  | { ok: true; data: T }
  | { ok: false; error: { code: string; message: string; detail?: any } }

// ---- NewspaperUI互換（右側新聞）----
export type NewsGenerateResponse = {
  issue: {
    paperName: string
    edition?: string
    publisher?: string
    publishDate: string // YYYY-MM-DD
    weekdayJa?: string
  }
  articles: Array<{
    id: string
    category?: string
    labelJa?: string
    importance?: number
    headline: string
    body: string
    tagged?: string
    image?: {
      slot?: number
      contentType?: string
      base64?: string
      alt?: string
    }
  }>
}

// ---- Setup ----
export type AdvanceSetupReq = {
  action: "setup"
  payload: {
    initialInvestment: number
    startYm: number // YYYYMM
    monthlySaving: number
  }
}

export type AdvanceSetupRes = {
  scenarioId: number
  currentYm: number // YYYYMM
}

// ---- Buy ----
export type IndustrySnapshot = {
  industryId: string | number
  industryName: string
  unitPrice: number
  changeRate: number // (%)
  holdings: number // 保有数
}

export type PriceSeries = {
  industryId: string | number
  points: number[] // 折れ線用（株価の時系列など）
  labels?: number[] // 任意：YYYYMM
}

export type AdvanceBuyInitReq = {
  action: "buy.init"
  payload: {
    scenarioId: number
    ym: number // YYYYMM
  }
}

export type AdvanceBuyInitRes = {
  ym: number // 現在月
  totalAssets: number
  industries: IndustrySnapshot[]
  chart: {
    series: PriceSeries[] // 各業界の株価データ（折れ線用）
  }
  news: NewsGenerateResponse
}

export type AdvanceBuyCommitReq = {
  action: "buy.commit"
  payload: {
    scenarioId: number
    ym: number // YYYYMM
    purchases: Array<{
      industryId: string | number
      shares: number
    }>
  }
}

export type AdvanceBuyCommitRes = AdvanceBuyInitRes & {
  nextYm?: number
}

// ---- Result ----
export type AdvanceResultReq = {
  action: "result"
  payload: {
    scenarioId: number
  }
}

export type AdvanceResultRes = {
  currentYm: number // YYYYMM
  totalAssetsSeries: number[] // 総資産推移（折れ線）
  labels?: number[] // 任意：YYYYMM
  comment: string
}
