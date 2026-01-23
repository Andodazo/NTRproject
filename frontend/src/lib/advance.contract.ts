// src/lib/advance.contract.ts

export type AdvanceRequest =
  | {
      action: "scenario.create"
      payload: { initialInvestment: number; startYm: number; monthlySaving: number }
    }
  | {
      action: "news.generate"
      payload: { scenarioId: number; ym: string; industryId: string }
    }
  | {
      action: "result.summary"
      payload: { scenarioId: number }
    }

// ---- responses (data) ----
export type ScenarioCreateData = { scenarioId: number }

export type ResultSummaryData = {
  monthLabel: string
  points: number[]
  comment: string
}
