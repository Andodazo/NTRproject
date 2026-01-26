// server/api/advance.post.ts
import { defineEventHandler, readBody, createError } from "h3"
import { generateNewsLogic, type NewsResponse } from "./news_generate.post"

const NEWS_PROMISE_CACHE = new Map<string, Promise<NewsResponse | undefined>>()

type ActionType = "buy.init" | "buy.commit" | "result.summary"
type OrderItem = { industryId: number; shares: number }

type AdvanceRequestBody = {
  action: ActionType
  userId?: number
  scenarioId?: number
  ym?: number | string // "YYYYMM" or "YYYY-MM"
  payload?: { orders?: OrderItem[] }
}

type PortfolioSnapshot = { ym: string; cash: number; stockValue: number; totalAsset: number }
type IndustryView = {
  industryId: number
  industryName: string
  currentPrice: number
  changeRate: number
  holdings: number
  series: number[]
}
type PortfolioApiResponse = {
  ok: boolean
  data?: { snapshots: PortfolioSnapshot[]; industries?: IndustryView[] }
}
type SaveApiResponse = { ok: boolean; data?: { saved: number } }

function ymToInt(ym: number | string): number {
  if (typeof ym === "number") return ym
  return Number(String(ym).replace(/[^\d]/g, "")) // "1984-01" -> 198401
}
function intToYmStr(ymInt: number): string {
  const y = Math.floor(ymInt / 100)
  const m = String(ymInt % 100).padStart(2, "0")
  return `${y}-${m}` // 表示・AI用
}
function intToYmDb(ymInt: number): string {
  // DBはYYYYMM
  const y = Math.floor(ymInt / 100)
  const m = String(ymInt % 100).padStart(2, "0")
  return `${y}${m}`
}
function nextYmIntOf(ymInt: number): number {
  const y = Math.floor(ymInt / 100)
  const m = ymInt % 100
  return m >= 12 ? (y + 1) * 100 + 1 : ymInt + 1
}

async function prefetchNews(userId: number, scenarioId: number, targetYmInt: number) {
  const cacheKey = `${scenarioId}-${targetYmInt}`
  if (NEWS_PROMISE_CACHE.has(cacheKey)) return NEWS_PROMISE_CACHE.get(cacheKey)

  const p = (async () => {
    try {
      const port = await $fetch<PortfolioApiResponse>("/api/portfolio", {
        method: "GET",
        query: {
          userId,
          scenarioId,
          toYm: intToYmDb(targetYmInt),
          limitMonths: 1,
          includeIndustries: 1,
          focusYm: intToYmDb(targetYmInt),
          seriesMonths: 2,
        },
      })

      const industries = port?.data?.industries ?? []
      const priceContext = industries.map((i) => ({
        industryId: Number(i.industryId),
        stockPrice: Number(i.currentPrice),
      }))

      const ymStr = intToYmStr(targetYmInt)
      const news = await generateNewsLogic(ymStr, 8, undefined, Math.random() < 0.3, priceContext)
      return news
    } catch (e) {
      console.error(`[Advance] prefetchNews FAILED ${cacheKey}`, e)
      return undefined
    }
  })()

  // 失敗(undefined)を永久キャッシュしない
  const wrapped = p.then((v) => {
    if (v == null) NEWS_PROMISE_CACHE.delete(cacheKey)
    return v
  })

  NEWS_PROMISE_CACHE.set(cacheKey, wrapped)
  return wrapped
}

async function buildTurnData(userId: number, scenarioId: number, ymInt: number) {
  const port = await $fetch<PortfolioApiResponse>("/api/portfolio", {
    method: "GET",
    query: {
      userId,
      scenarioId,
      toYm: intToYmDb(ymInt),
      limitMonths: 1,
      includeIndustries: 1,
      focusYm: intToYmDb(ymInt),
      seriesMonths: 24,
    },
  })

  if (!port?.ok) throw createError({ statusCode: 500, message: "portfolio.get failed" })

  const snap = port.data?.snapshots?.[0] ?? { cash: 0, stockValue: 0, totalAsset: 0 }
  const industries = port.data?.industries ?? []

  const cacheKey = `${scenarioId}-${ymInt}`

  // ニュース（当月）
  let news: NewsResponse | undefined
  let newsOk = false

  try {
    if (NEWS_PROMISE_CACHE.has(cacheKey)) {
      news = await NEWS_PROMISE_CACHE.get(cacheKey)
    } else {
      const priceContext = industries.map((i) => ({
        industryId: Number(i.industryId),
        stockPrice: Number(i.currentPrice),
      }))

      const ymStr = intToYmStr(ymInt)
      const p = Promise.resolve(
        generateNewsLogic(ymStr, 8, undefined, Math.random() < 0.3, priceContext)
      )
        .catch(() => undefined)
        .then((v) => {
          if (v == null) NEWS_PROMISE_CACHE.delete(cacheKey)
          return v
        })

      NEWS_PROMISE_CACHE.set(cacheKey, p)
      news = await p
    }
    newsOk = !!news
  } catch {
    newsOk = false
    news = undefined
    NEWS_PROMISE_CACHE.delete(cacheKey)
  }

  return {
    scenarioId,
    ym: intToYmStr(ymInt),
    totalAssets: Number(snap.totalAsset ?? 0),
    cash: Number(snap.cash ?? 0),
    industries,
    news,
    newsOk, // ★ 追加：ニュースが本当に取れたか
  }
}

export default defineEventHandler(async (event) => {
  const body = await readBody<AdvanceRequestBody>(event).catch(() => null)
  if (!body?.action) throw createError({ statusCode: 400, message: "action がありません" })

  const userId = Number(body.userId ?? 1)
  const scenarioId = Number(body.scenarioId)
  if (!Number.isFinite(scenarioId) || scenarioId <= 0) {
    throw createError({ statusCode: 400, message: "scenarioId がありません" })
  }

  try {
    switch (body.action) {
      case "buy.init": {
        if (!body.ym) throw createError({ statusCode: 400, message: "Missing ym (YYYYMM or YYYY-MM)" })
        const ymInt = ymToInt(body.ym)

        const turn = await buildTurnData(userId, scenarioId, ymInt)

        // 来月先読み（失敗してもOK）
        const next = nextYmIntOf(ymInt)
        prefetchNews(userId, scenarioId, next).catch(() => {})

        return turn
      }

      case "buy.commit": {
        if (!body.ym) throw createError({ statusCode: 400, message: "Missing ym (YYYYMM or YYYY-MM)" })
        const orders = body.payload?.orders
        if (!Array.isArray(orders) || orders.length === 0) {
          throw createError({ statusCode: 400, message: "Missing orders" })
        }

        const currentYmInt = ymToInt(body.ym)

        const saveRes = await $fetch<SaveApiResponse>("/api/save", {
          method: "POST",
          body: {
            userId,
            scenarioId,
            rows: orders.map((o) => ({
              years: intToYmDb(currentYmInt), // ✅ DBはYYYYMM
              industryId: Number(o.industryId),
              numberShares: Number(o.shares),
            })),
          },
        })
        if (!saveRes?.ok) throw createError({ statusCode: 500, message: "Save failed" })

        const next = nextYmIntOf(currentYmInt)

        // 次月ニュース先読み（失敗しても落とさない）
        prefetchNews(userId, scenarioId, next).catch(() => {})

        // 次の次も裏で
        const afterNext = nextYmIntOf(next)
        prefetchNews(userId, scenarioId, afterNext).catch(() => {})

        // ✅ buy.commit の返却は nextYm のみ（フロントが拾う）
        return { ok: true, nextYm: intToYmStr(next) }
      }

      case "result.summary": {
        if (!body.ym) throw createError({ statusCode: 400, message: "Missing ym (YYYYMM or YYYY-MM)" })
        const ymInt = ymToInt(body.ym)

        const port = await $fetch<PortfolioApiResponse>("/api/portfolio", {
          method: "GET",
          query: { userId, scenarioId, toYm: intToYmDb(ymInt), limitMonths: 120 },
        })
        if (!port?.ok) throw createError({ statusCode: 500, message: "結果取得に失敗しました" })

        const snaps = port.data?.snapshots ?? []
        const points = snaps.map((s) => Number(s.totalAsset ?? 0))

        const monthLabel = `${String(Math.floor(ymInt / 100))}年${String(ymInt % 100).padStart(2, "0")}月`

        // ★ Resultのコメントは「ニュース生成時の comment」にする
        // 失敗してもResultは表示したいので、ここは try/catch で落とさない
        let newsComment = ""
        try {
          const news = await prefetchNews(userId, scenarioId, ymInt)
          newsComment = String(news?.comment?.text ?? "").trim()
        } catch {
          newsComment = ""
        }

        // 次月ニュースは裏で
        const next = nextYmIntOf(ymInt)
        prefetchNews(userId, scenarioId, next).catch(() => {})

        return {
          asOfYm: intToYmStr(ymInt),
          monthLabel,
          points,
          comment: newsComment || "（ニュース解説を生成できませんでした）",
        }
      }

      default:
        throw createError({ statusCode: 400, message: `Unknown action: ${body.action}` })
    }
  } catch (e: any) {
    console.error(`[Advance][${body.action}] error`, e)
    throw createError({ statusCode: e.statusCode || 500, message: e.message || "Server Error" })
  }
})
