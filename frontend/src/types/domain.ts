export type ScenarioInput = {
  initialInvestment: number
  startYears: number
  monthlyContribution: number
}

export type Industry = {
  industry_id: number
  industry_name: string
}

export type BuyOrder = {
  industry_id: number
  shares: number
}

export type PortfolioRow = {
  industry_id: number
  industry_name: string
  price: number
  shares: number
  value: number
}

export type ResultSummary = {
  asOf: string // YYYY-MM
  cash: number
  totalAssets: number
  principal: number
  rows: PortfolioRow[]
}

export type TimePoint = {
  ym: string // YYYY-MM
  totalAssets: number
  principal: number
}
