// server/api/advance.post.ts
import { defineEventHandler, readBody, createError } from "h3"
import { generateNewsLogic, type NewsResponse } from "./news_generate.post"

const NEWS_PROMISE_CACHE = new Map<string, Promise<NewsResponse>>() // 成功・失敗(throw)含めてPromiseで持つ

// ========== ★ 追加：prefetch の同時実行を 1 本に制限するキュー ==========
let PREFETCH_QUEUE: Promise<void> = Promise.resolve()

function enqueuePrefetch(task: () => Promise<void>) {
  // 直列化（同時に2本以上 Gemini を叩かない）
  PREFETCH_QUEUE = PREFETCH_QUEUE
    .then(() => task())
    .catch(() => {})
  return PREFETCH_QUEUE
}

// ========== ★ 追加：429 が出たら一定時間 prefetch を止める ==========
let PREFETCH_COOLDOWN_UNTIL = 0

function nowMs() {
  return Date.now()
}

function parseRetryAfterMs(err: any): number {
  // Geminiのエラーメッセージには "Please retry in 58.50s" や retryDelay:"58s" が含まれることがある
  const msg = String(err?.message ?? "")
  const m1 = msg.match(/Please retry in\s+([0-9.]+)s/i)
  if (m1) return Math.ceil(Number(m1[1]) * 1000)

  const m2 = msg.match(/"retryDelay"\s*:\s*"(\d+)s"/i)
  if (m2) return Number(m2[1]) * 1000

  // 取れなければ短めに
  return 30_000
}

function markCooldownFromError(err: any) {
  const status = Number(err?.status ?? err?.statusCode ?? 0)
  if (status === 429) {
    const wait = parseRetryAfterMs(err)
    PREFETCH_COOLDOWN_UNTIL = Math.max(PREFETCH_COOLDOWN_UNTIL, nowMs() + wait)
  }
}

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
function nextYmIntOf(ymInt: number): number {
  const y = Math.floor(ymInt / 100)
  const m = ymInt % 100
  return m >= 12 ? (y + 1) * 100 + 1 : ymInt + 1
}

function cacheKeyOf(scenarioId: number, ymInt: number) {
  return `${scenarioId}-${ymInt}`
}

// ====== ★ ニュース生成Promiseを「同じキーなら使い回す」 ======
function getOrCreateNewsPromise(params: {
  scenarioId: number
  ymInt: number
  ymStr: string
  priceContext: Array<{ industryId: number; stockPrice: number }>
}): Promise<NewsResponse> {
  const key = cacheKeyOf(params.scenarioId, params.ymInt)
  const hit = NEWS_PROMISE_CACHE.get(key)
  if (hit) return hit

  const p = (async () => {
    try {
      // fakeFlag は一旦OFF推奨（毎回似る原因にもなるし、評価もブレる）
      const news = await generateNewsLogic(params.ymStr, 8, undefined, false, params.priceContext)
      return news
    } catch (e: any) {
      // 失敗はキャッシュしない（次回リトライ可能にする）
      NEWS_PROMISE_CACHE.delete(key)
      markCooldownFromError(e)
      throw e
    }
  })()

  NEWS_PROMISE_CACHE.set(key, p)
  return p
}

// ====== ★ prefetch（来月用） ======
function prefetchNews(userId: number, scenarioId: number, targetYmInt: number) {
  // 429クールダウン中はprefetchをスキップ（当月表示には影響させない）
  if (nowMs() < PREFETCH_COOLDOWN_UNTIL) return

  const key = cacheKeyOf(scenarioId, targetYmInt)
  if (NEWS_PROMISE_CACHE.has(key)) return // 既に仕込まれてる

  // “並列に見せる”けど、Gemini叩くのはキューで1本ずつ
  enqueuePrefetch(async () => {
    if (nowMs() < PREFETCH_COOLDOWN_UNTIL) return

    try {
      const port = await $fetch<PortfolioApiResponse>("/api/portfolio", {
        method: "GET",
        query: {
          userId,
          scenarioId,
          toYm: String(targetYmInt),
          limitMonths: 1,
          includeIndustries: 1,
          focusYm: String(targetYmInt),
          seriesMonths: 1,
        },
      })

      const industries = port?.data?.industries ?? []
      const priceContext = industries.map((i) => ({
        industryId: Number(i.industryId),
        stockPrice: Number(i.currentPrice),
      }))

      const ymStr = intToYmStr(targetYmInt)

      // ★ Promiseをキャッシュに入れた上で作る（同時アクセスも1本にまとまる）
      await getOrCreateNewsPromise({ scenarioId, ymInt: targetYmInt, ymStr, priceContext })
    } catch (e: any) {
      // 失敗は握りつぶし（画面は止めない）
      // ただしCooldownはmarkCooldownFromError内で更新済み
      console.error(`[Advance] prefetchNews FAILED ${key}`, e?.message ?? e)
    }
  })
}

// buy画面のturnData
async function buildTurnData(userId: number, scenarioId: number, ymInt: number) {
  const port = await $fetch<PortfolioApiResponse>("/api/portfolio", {
    method: "GET",
    query: {
      userId,
      scenarioId,
      toYm: String(ymInt),
      limitMonths: 1,
      includeIndustries: 1,
      focusYm: String(ymInt),
      seriesMonths: 24,
    },
  })

  if (!port?.ok) throw createError({ statusCode: 500, message: "portfolio.get failed" })

  const snap = port.data?.snapshots?.[0] ?? { cash: 0, stockValue: 0, totalAsset: 0 }
  const industries = port.data?.industries ?? []

  // ★ 当月ニュースは「必ず生成して返す」
  const priceContext = industries.map((i) => ({
    industryId: Number(i.industryId),
    stockPrice: Number(i.currentPrice),
  }))

  const ymStr = intToYmStr(ymInt)
  let news: NewsResponse
  try {
    news = await getOrCreateNewsPromise({ scenarioId, ymInt, ymStr, priceContext })
  } catch (e: any) {
    // 当月ニュース生成が落ちたら buy.init 自体を落とす（モックに逃げない）
    const msg = e?.message ? String(e.message) : "News generation failed"
    throw createError({ statusCode: 500, message: msg })
  }

  return {
    scenarioId,
    ym: intToYmStr(ymInt),
    totalAssets: Number(snap.totalAsset ?? 0),
    cash: Number(snap.cash ?? 0),
    industries,
    news,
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

        // 当月: 生成して返す
        const turn = await buildTurnData(userId, scenarioId, ymInt)

        // 来月: 裏で仕込む（awaitしない＝画面待ちなし）
        const next = nextYmIntOf(ymInt)
        prefetchNews(userId, scenarioId, next)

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
              years: String(currentYmInt).replace(/[^\d]/g, ""), // YYYYMM
              industryId: Number(o.industryId),
              numberShares: Number(o.shares),
            })),
          },
        })
        if (!saveRes?.ok) throw createError({ statusCode: 500, message: "Save failed" })

        const next = nextYmIntOf(currentYmInt)

        // ★ commit時点ではニュース生成しない（buy.initで当月+来月を作るので十分）
        return { ok: true, nextYm: intToYmStr(next) }
      }

      case "result.summary": {
        if (!body.ym) throw createError({ statusCode: 400, message: "Missing ym (YYYYMM or YYYY-MM)" })
        const ymInt = ymToInt(body.ym)

        const port = await $fetch<PortfolioApiResponse>("/api/portfolio", {
          method: "GET",
          query: { userId, scenarioId, toYm: String(ymInt).replace(/[^\d]/g, ""), limitMonths: 120 },
        })

        if (!port?.ok) throw createError({ statusCode: 500, message: "結果取得に失敗しました" })

        const snaps = port.data?.snapshots ?? []
        const points = snaps.map((s) => Number(s.totalAsset ?? 0))

        const last = snaps[snaps.length - 1]
        const prev = snaps.length >= 2 ? snaps[snaps.length - 2] : null
        const currentTotal = Number(last?.totalAsset ?? 0)
        const diff = prev && last ? Number(last.totalAsset) - Number(prev.totalAsset) : 0

        const monthLabel = `${String(Math.floor(ymInt / 100))}年${String(ymInt % 100).padStart(2, "0")}月`

        const comment =
          snaps.length < 2
            ? `${monthLabel}のシミュレーションを開始しました。次の月のニュースを確認して投資先を選びましょう。`
            : diff >= 0
              ? `${monthLabel}は資産が増加しました（+${diff.toLocaleString()}円）。総資産は ${currentTotal.toLocaleString()}円です。次月も分散とニュースの材料を意識しましょう。`
              : `${monthLabel}は資産が減少しました（${diff.toLocaleString()}円）。総資産は ${currentTotal.toLocaleString()}円です。焦らずニュースと推移を見て判断しましょう。`

        return {
          asOfYm: intToYmStr(ymInt),
          monthLabel,
          points,
          comment,
          currentTotal,
          diff,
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
