// src/lib/api.ts
import { advancePost } from "./advance"
import type { BuyInitResponse, ResultSummaryResponse, NewsGenerateResponse } from "./mockAdvance"

// ---- SetupPage ----
export async function createScenario(req: {
  initialInvestment: number
  startYear: number      // YYYYMM
  monthlySaving: number
}): Promise<{ scenarioId: number; currentYm: string }> {
  return await advancePost({
    action: "scenario.create",
    payload: req,
  })
}

// ---- BuyPage ----
export async function buyInit(req: { scenarioId: number; ym?: string }): Promise<BuyInitResponse> {
  return await advancePost({
    action: "buy.init",
    scenarioId: req.scenarioId,
    ym: req.ym,
  })
}

export async function buyCommit(req: {
  scenarioId: number
  ym?: string
  industryId: number
  shares: number
}): Promise<BuyInitResponse> {
  return await advancePost({
    action: "buy.commit",
    scenarioId: req.scenarioId,
    ym: req.ym,
    payload: { industryId: req.industryId, shares: req.shares },
  })
}

// 互換：既存BuyPageが newsGenerate を呼んでる場合用（後で消してOK）
export async function newsGenerate(req: { scenarioId: number; ym?: string; industryId?: string }) : Promise<NewsGenerateResponse> {
  const data = await buyInit({ scenarioId: req.scenarioId, ym: req.ym })
  return data.news
}

// ---- ResultPage ----
export async function getResultSummary(scenarioId: number): Promise<ResultSummaryResponse> {
  return await advancePost({
    action: "result.summary",
    scenarioId,
  })
}
