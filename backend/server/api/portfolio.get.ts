// server/api/portfolio.get.ts
import mysql from "mysql2/promise"
import { defineEventHandler, getQuery } from "h3"

// =========================================================
// 型
// =========================================================
type ErrorLevel = "Info" | "Warning" | "Error" | "Critical"

interface ErrorInfo {
  id: string
  level: ErrorLevel
  text: string
}

interface PortfolioSnapshot {
  ym: string // YYYYMM
  cash: number
  stockValue: number
  totalAsset: number
}

type IndustryView = {
  industryId: number
  industryName: string
  currentPrice: number
  changeRate: number
  holdings: number
  series: number[]
}

interface PortfolioResponse {
  ok: boolean
  data?: {
    userId: number
    scenarioId: number
    snapshots: PortfolioSnapshot[]
    industries?: IndustryView[]
    debug: any
  }
  error?: ErrorInfo
  debug?: any
}

// =========================================================
// util
// =========================================================
function makeRequestId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

function buildError(id: string, level: ErrorLevel, text: string): ErrorInfo {
  return { id, level, text }
}

function isMysqlError(e: any) {
  return !!e && (e.code || e.sqlState || e.sqlMessage)
}

function onlyDigits6(s: any): string {
  const d = String(s ?? "").replace(/[^\d]/g, "")
  return d.length >= 6 ? d.slice(0, 6) : d
}

function ymToInt(ym: string): number {
  const d = onlyDigits6(ym)
  return Number(d)
}

function intToYm(ymInt: number): string {
  const y = Math.floor(ymInt / 100)
  const m = String(ymInt % 100).padStart(2, "0")
  return `${y}${m}` // YYYYMM
}

// delta months: -1, +1, ...
function addMonths(ymInt: number, delta: number): number {
  const y = Math.floor(ymInt / 100)
  const m = ymInt % 100
  const total = y * 12 + (m - 1) + delta
  const ny = Math.floor(total / 12)
  const nm = (total % 12) + 1
  return ny * 100 + nm
}

function buildYmRangeEndAt(focusYmInt: number, months: number): { startYm: string; endYm: string } {
  const m = Math.max(1, Math.floor(months))
  const start = addMonths(focusYmInt, -(m - 1))
  return { startYm: intToYm(start), endYm: intToYm(focusYmInt) }
}

// =========================================================
// handler
// =========================================================
export default defineEventHandler<Promise<PortfolioResponse>>(async (event) => {
  const requestId = makeRequestId()
  const tag = `[portfolio][${requestId}]`

  const q = getQuery(event)

  const userId = Number(q.userId)
  const scenarioId = Number(q.scenarioId)

  const fromYm = q.fromYm ? onlyDigits6(q.fromYm) : null
  const toYm = q.toYm ? onlyDigits6(q.toYm) : null
  let limitMonths = q.limitMonths ? Number(q.limitMonths) : 120
  if (!Number.isFinite(limitMonths) || limitMonths <= 0) limitMonths = 120

  const includeIndustries = String(q.includeIndustries ?? "0") === "1"
  const focusYm = q.focusYm ? onlyDigits6(q.focusYm) : null
  let seriesMonths = q.seriesMonths ? Number(q.seriesMonths) : 24
  if (!Number.isFinite(seriesMonths) || seriesMonths <= 0) seriesMonths = 24
  if (seriesMonths > 120) seriesMonths = 120

  console.log(tag, "START", {
    userId,
    scenarioId,
    fromYm,
    toYm,
    limitMonths,
    includeIndustries,
    focusYm,
    seriesMonths,
    rawQuery: q,
  })

  const host = process.env.MYSQL_HOST || "db"
  const port = Number(process.env.MYSQL_PORT_INTERNAL || "3306")
  const user = process.env.MYSQL_USER || "ntr"
  const password = process.env.MYSQL_PASSWORD || "ntrpass"
  const database = process.env.MYSQL_DATABASE || "ntr"

  const baseDebug = {
    requestId,
    query: {
      userId,
      scenarioId,
      fromYm,
      toYm,
      limitMonths,
      includeIndustries,
      focusYm,
      seriesMonths,
    },
  }

  let conn: mysql.Connection | null = null

  try {
    console.log(tag, "DB CONNECT...")
    conn = await mysql.createConnection({ host, port, user, password, database })
    console.log(tag, "DB CONNECT OK")

    // ==============================
    // scenario
    // ==============================
    console.log(tag, "SQL scenario_trn...")
    const [scenarioRows] = await conn.execute<any[]>(
      `
      SELECT years_start, initial_investment, monthly_savings_amount
      FROM scenario_trn
      WHERE user_id = ? AND scenario_id = ?
      `,
      [userId, scenarioId]
    )
    console.log(tag, "SQL scenario_trn DONE", { count: scenarioRows.length })

    if (!scenarioRows.length) {
      return {
        ok: false,
        error: buildError("ER014", "Info", "対象データが存在しません。"),
        debug: { ...baseDebug, where: "scenario_trn", detail: "scenario not found" },
      }
    }

    const scenario = scenarioRows[0]
    const yearsStart = onlyDigits6(scenario.years_start) // ← 必ず YYYYMM
    const initialInvestment = Number(scenario.initial_investment)
    const monthlySavings = Number(scenario.monthly_savings_amount)

    // ==============================
    // prices + holdings  (snapshots用)
    // ==============================
    const calcStartYm = yearsStart

    const params: any[] = [userId, scenarioId, calcStartYm]
    let toYmClause = ""
    if (toYm) {
      toYmClause = " AND p.years <= ? "
      params.push(toYm)
    }

    const [rows] = await conn.execute<any[]>(
      `
      SELECT
        p.years          AS ym,
        p.industry_id    AS industryId,
        p.stock_price    AS price,
        h.number_shares  AS shares
      FROM stock_price_monthly_mst p
      LEFT JOIN user_log_trn h
        ON h.user_id = ?
       AND h.scenario_id = ?
       AND h.years = p.years
       AND h.industry_id = p.industry_id
      WHERE p.years >= ?
        ${toYmClause}
        AND p.industry_id <> 1
      ORDER BY p.years, p.industry_id
      `,
      params
    )

    if (!rows.length) {
      return {
        ok: false,
        error: buildError("ER014", "Info", "対象データが存在しません。"),
        debug: {
          ...baseDebug,
          where: "stock_price_monthly_mst",
          detail: "stock price not found in range",
          calcStartYm,
          toYm,
        },
      }
    }

    // ym grouping
    const byYm = new Map<string, any[]>()
    for (const r of rows) {
      const ym = onlyDigits6(r.ym)
      if (!byYm.has(ym)) byYm.set(ym, [])
      byYm.get(ym)!.push(r)
    }
    const ymsAll = Array.from(byYm.keys()).sort()

    // ==============================
    // snapshots calc
    // ==============================
    let cash = initialInvestment
    const prevShares = new Map<number, number>()
    const snapshotsAll: PortfolioSnapshot[] = []

    for (const ym of ymsAll) {
      cash += monthlySavings

      let stockValue = 0
      for (const r of byYm.get(ym)!) {
        const industryId = Number(r.industryId)
        const price = Number(r.price)

        const prev = prevShares.get(industryId) ?? 0
        const cur = r.shares == null ? prev : Number(r.shares)

        const delta = cur - prev
        cash -= delta * price

        stockValue += cur * price
        prevShares.set(industryId, cur)
      }

      snapshotsAll.push({
        ym,
        cash: Math.round(cash),
        stockValue: Math.round(stockValue),
        totalAsset: Math.round(cash + stockValue),
      })
    }

    // return range
    let snapshots = snapshotsAll
    if (fromYm) snapshots = snapshots.filter((s) => s.ym >= fromYm)
    if (toYm) snapshots = snapshots.filter((s) => s.ym <= toYm)
    snapshots = snapshots.slice(-limitMonths)

    // ==============================
    // industries (optional)
    // ==============================
    let industries: IndustryView[] | undefined = undefined
    if (includeIndustries) {
      // focusYm が無ければ toYm → それも無ければ最後のYM
      const focusYmStr = focusYm || toYm || snapshots[snapshots.length - 1]?.ym || yearsStart
      const focusYmInt = ymToInt(focusYmStr)
      const prevYmInt = addMonths(focusYmInt, -1)

      // industry names
      const [nameRows] = await conn.execute<any[]>(
        `SELECT industry_id, industry_name FROM industry_mst WHERE industry_id IN (2,3,4,5,6)`
      )
      const nameMap = new Map<number, string>()
      for (const r of nameRows) nameMap.set(Number(r.industry_id), String(r.industry_name))

      // holdings are from prev month (buy.init before purchase)
      const [holdRows] = await conn.execute<any[]>(
        `
        SELECT industry_id, number_shares
        FROM user_log_trn
        WHERE user_id = ? AND scenario_id = ? AND years = ?
        `,
        [userId, scenarioId, intToYm(prevYmInt)]
      )
      const holdMap = new Map<number, number>()
      for (const r of holdRows) holdMap.set(Number(r.industry_id), Number(r.number_shares))

      // price series range
      const range = buildYmRangeEndAt(focusYmInt, seriesMonths)
      const [priceRows] = await conn.execute<any[]>(
        `
        SELECT years, industry_id, stock_price
        FROM stock_price_monthly_mst
        WHERE years BETWEEN ? AND ?
          AND industry_id IN (2,3,4,5,6)
        ORDER BY years, industry_id
        `,
        [range.startYm, range.endYm]
      )

      // group price series by industry
      const seriesMap = new Map<number, number[]>()
      for (const id of [2, 3, 4, 5, 6]) seriesMap.set(id, [])
      for (const r of priceRows) {
        const id = Number(r.industry_id)
        const p = Number(r.stock_price)
        if (!seriesMap.has(id)) seriesMap.set(id, [])
        seriesMap.get(id)!.push(p)
      }

      // current & prev price for changeRate
      // 最後の2点で計算（なければ 0）
      industries = [2, 3, 4, 5, 6].map((id) => {
        const s = seriesMap.get(id) ?? []
        const cur = s.length >= 1 ? s[s.length - 1] : 0
        const prev = s.length >= 2 ? s[s.length - 2] : cur
        const changeRate = prev === 0 ? 0 : Number((cur / prev).toFixed(4))
        const holdings = holdMap.get(id) ?? 0

        return {
          industryId: id,
          industryName: nameMap.get(id) ?? `Industry ${id}`,
          currentPrice: Number(cur),
          changeRate,
          holdings,
          series: s,
        }
      })
    }

    const res: PortfolioResponse = {
      ok: true,
      data: {
        userId,
        scenarioId,
        snapshots,
        industries,
        debug: {
          ...baseDebug,
          scenarioRow: {
            years_start: yearsStart,
            initial_investment: initialInvestment,
            monthly_savings_amount: monthlySavings,
          },
          returnedRange: {
            first: snapshots[0]?.ym,
            last: snapshots[snapshots.length - 1]?.ym,
            months: snapshots.length,
          },
        },
      },
    }

    console.log(tag, "END OK")
    return res
  } catch (e: any) {
    if (isMysqlError(e)) {
      console.error(tag, "ER006 mysql error", {
        code: e.code,
        sqlState: e.sqlState,
        sqlMessage: e.sqlMessage,
        message: e.message,
      })
      return {
        ok: false,
        error: buildError("ER006", "Error", "データベースからの取得に失敗しました。"),
        debug: { ...baseDebug, where: "mysql", message: e.message },
      }
    }

    console.error(tag, "ER010 unexpected error", { name: e?.name, message: e?.message })
    return {
      ok: false,
      error: buildError("ER010", "Critical", "不明なエラーが発生しました。"),
      debug: { ...baseDebug, where: "unexpected", message: e?.message },
    }
  } finally {
    if (conn) {
      console.log(tag, "DB CLOSE")
      try {
        await conn.end()
      } catch {
        // ignore
      }
    }
  }
})
