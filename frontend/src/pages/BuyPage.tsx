// src/pages/BuyPage.tsx
import { useEffect, useMemo, useState } from "react"
import { useNavigate } from "react-router-dom"
import { NewspaperUI } from "../components/NewspaperUI"
import { buyCommit, buyInit } from "../lib/api"
import { getScenarioId, getCurrentYm, setCurrentYm } from "../lib/storage"

type NewsIssue = {
  paperName: string
  edition: string
  publisher: string
  publishDate: string
}
type NewsImage = { slot?: 1 | 2 | 3 | 4; contentType?: string; base64?: string }
type NewsArticle = {
  id: string
  category?: string
  labelJa?: string
  importance: number
  headline: string
  body: string
  image?: NewsImage
}

// ★ 追加：news.comment の型
type NewsComment = {
  text: string
  relatedArticleIds?: string[]
}

type BuyInitIndustry = {
  industryId: number
  industryName: string
  currentPrice: number
  changeRate: number
  holdings: number
  series: number[]
}

type BuyInitResponse = {
  scenarioId: number
  ym: string
  totalAssets: number
  cash?: number
  industries: BuyInitIndustry[]
  // ★ 追加：comment を含める
  news?: { issue: NewsIssue; articles: NewsArticle[]; comment?: NewsComment }
}

function onlyDigits(s: string) {
  return (s ?? "").replace(/[^\d]/g, "")
}
function normalizeYmToDash(ym: string) {
  const d = onlyDigits(ym)
  if (d.length === 6) return `${d.slice(0, 4)}-${d.slice(4, 6)}`
  if (/^\d{4}-\d{2}$/.test(ym)) return ym
  return ym
}

const INDUSTRY_LABELS: Record<number, string> = {
  2: "情報・通信業",
  3: "食料品",
  4: "不動産業",
  5: "小売業",
  6: "石油・石炭製品",
}
const INDUSTRY_IDS = [2, 3, 4, 5, 6] as const

function SimpleChart({ points }: { points: number[] }) {
  const w = 520
  const h = 220
  const max = Math.max(1, ...points)
  const step = points.length <= 1 ? w : w / (points.length - 1)
  const d = points
    .map((p, i) => {
      const x = i * step
      const y = h - (p / max) * h
      return `${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`
    })
    .join(" ")

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full">
      <rect x="0" y="0" width={w} height={h} fill="white" />
      {Array.from({ length: 6 }).map((_, i) => {
        const y = (h / 5) * i
        return <line key={i} x1={0} y1={y} x2={w} y2={y} stroke="#e5e7eb" strokeWidth={1} />
      })}
      <path d={d} fill="none" stroke="#1f4e79" strokeWidth={3} />
    </svg>
  )
}

const RESULT_YM_KEY = "ntr_resultYm"
const RESULT_NEWS_COMMENT_KEY = "ntr_resultNewsComment"

export default function BuyPage() {
  const nav = useNavigate()
  const scenarioId = getScenarioId()

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [data, setData] = useState<BuyInitResponse | null>(null)

  const [industryId, setIndustryId] = useState<number>(2)
  const [sharesNum, setSharesNum] = useState<number>(0)

  type SavedOrder = { industryId: number; shares: number }
  const [saved, setSaved] = useState<SavedOrder[]>([])

  useEffect(() => {
    let alive = true

    async function load() {
      try {
        setLoading(true)
        setError(null)

        if (!scenarioId) {
          setError("シナリオが選択されていません。Setupから開始してください。")
          setLoading(false)
          return
        }

        const ym = getCurrentYm()
        const res = (await buyInit({ scenarioId, ym })) as BuyInitResponse
        if (!alive) return

        const fixed: BuyInitResponse = { ...res, ym: normalizeYmToDash(res.ym) }
        setData(fixed)
        setCurrentYm(fixed.ym)
        setIndustryId(fixed.industries?.[0]?.industryId ?? 2)
      } catch (e: any) {
        if (!alive) return
        setError(e?.message ?? "Buy 初期取得に失敗しました")
      } finally {
        if (alive) setLoading(false)
      }
    }

    load()
    return () => {
      alive = false
    }
  }, [scenarioId])

  const industries = useMemo(() => {
    const list = data?.industries ?? []
    const byId = new Map<number, BuyInitIndustry>()
    for (const it of list) byId.set(it.industryId, it)

    return INDUSTRY_IDS.map((id) => {
      const hit = byId.get(id)
      if (hit) return { ...hit, industryName: INDUSTRY_LABELS[id] ?? hit.industryName }
      return {
        industryId: id,
        industryName: INDUSTRY_LABELS[id] ?? `Industry ${id}`,
        currentPrice: 0,
        changeRate: 0,
        holdings: 0,
        series: [],
      }
    })
  }, [data])

  const selected = useMemo(() => {
    return industries.find((x) => x.industryId === industryId) ?? industries[0] ?? null
  }, [industries, industryId])

  const totalAssets = data?.totalAssets ?? 0
  const cashText = useMemo(() => `¥ ${Math.round(totalAssets).toLocaleString()}`, [totalAssets])

  const unitPrice = selected?.currentPrice ?? 0
  const evalAmount = Math.max(0, Math.floor(sharesNum)) * unitPrice

  const chartSeries = useMemo(() => {
    const s = selected?.series ?? []
    if (s.length >= 6) return s
    if (s.length === 2) return [s[0], s[0], s[0], s[1], s[1], s[1]]
    if (s.length === 1) return [s[0], s[0], s[0], s[0], s[0], s[0]]
    if (unitPrice > 0) return [unitPrice, unitPrice, unitPrice, unitPrice, unitPrice, unitPrice]
    return []
  }, [selected, unitPrice])

  const onSave = () => {
    if (!data) return
    const id = selected?.industryId ?? industryId
    const qty = Math.max(0, Math.floor(sharesNum))

    if (qty <= 0) {
      setError("株数を入力してください")
      return
    }
    setError(null)

    setSaved((prev) => {
      const idx = prev.findIndex((x) => x.industryId === id)
      if (idx >= 0) {
        const next = [...prev]
        next[idx] = { industryId: id, shares: qty }
        return next
      }
      return [...prev, { industryId: id, shares: qty }]
    })
  }

  const onPurchase = async () => {
    if (!data) return
    if (saved.length === 0) {
      setError("保存された購入内容がありません")
      return
    }

    try {
      setError(null)

      // Result表示は「当月」
      sessionStorage.setItem(RESULT_YM_KEY, data.ym)

      // ★ ニュース解説コメント（欲しいやつ）をResultへ渡す
      const newsComment = data?.news?.comment?.text
      if (typeof newsComment === "string" && newsComment.trim()) {
        sessionStorage.setItem(RESULT_NEWS_COMMENT_KEY, newsComment.trim())
        console.log("[Buy] saved RESULT_NEWS_COMMENT_KEY:", newsComment.trim().slice(0, 60) + "...")
      } else {
        sessionStorage.removeItem(RESULT_NEWS_COMMENT_KEY)
        console.warn("[Buy] RESULT_NEWS_COMMENT_KEY not saved (no news.comment.text)")
      }

      await buyCommit({
        scenarioId: data.scenarioId,
        ym: data.ym,
        orders: saved,
      })

      setSaved([])
      setSharesNum(0)
      nav("/result")
    } catch (e: any) {
      setError(e?.message ?? "購入に失敗しました")
    }
  }

  return (
    <div className="min-h-screen bg-white p-[10px]">
      <div className="border border-black p-[10px]">
        <div className="flex gap-[10px] items-start">
          <div className="w-[425px] h-[815px] pr-[6px]">
            <div className="w-[425px]">
              <div className="border border-black p-[10px]">
                <div className="text-[18px] font-bold">株価推移（参考）</div>
                <div className="mt-[10px] h-[300px] border border-black bg-white flex items-center justify-center text-[12px] text-black">
                  {chartSeries.length >= 2 ? (
                    <div className="w-full h-full p-[8px]">
                      <SimpleChart points={chartSeries} />
                    </div>
                  ) : (
                    <>（読み込み中）</>
                  )}
                </div>
              </div>

              <div className="mt-[10px]">
                <div className="text-[18px]">現在の総資産額</div>
                <div className="mt-[6px] h-[40px] w-[340px] border border-black bg-[#cccccc] px-[10px] flex items-center text-[24px] font-bold">
                  {cashText}
                </div>
              </div>

              <div className="mt-[10px]">
                <div className="text-[18px]">1株当たりの株価</div>
                <div className="mt-[6px] h-[32px] w-[340px] border border-black bg-[#cccccc] px-[10px] flex items-center text-[14px]">
                  銘柄：{selected?.industryName ?? "―"}　¥ {unitPrice}　{selected ? `${selected.changeRate}%` : "0%"}　
                  {selected?.holdings ?? 0}株
                </div>
              </div>

              <div className="mt-[10px] border-t border-black" />

              <div className="mt-[10px]">
                <div className="text-[18px] font-bold">購入内容</div>

                <div className="mt-[10px] flex items-center gap-[10px]">
                  <div className="w-[90px] text-[16px]">業界名</div>

                  <select
                    className="h-[34px] w-[240px] border border-black bg-[#cccccc] px-[10px] text-[16px]"
                    value={industryId}
                    onChange={(e) => setIndustryId(Number(e.target.value))}
                    disabled={!data || loading}
                  >
                    {industries.map((it) => (
                      <option key={it.industryId} value={it.industryId}>
                        {it.industryName}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    className="h-[46px] w-[46px] border-2 border-black bg-[#2f75ff] text-white text-[16px] font-bold"
                    onClick={onSave}
                    disabled={!data || loading}
                  >
                    保存
                  </button>
                </div>

                <div className="mt-[10px] flex items-center gap-[10px]">
                  <div className="w-[90px] text-[16px]">株数</div>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    className="h-[50px] w-[200px] border border-black bg-[#cccccc] px-[10px] text-[18px]"
                    value={sharesNum}
                    onChange={(e) => setSharesNum(Math.max(0, Math.floor(Number(e.target.value) || 0)))}
                    disabled={!data || loading}
                  />
                </div>

                <div className="mt-[10px] flex items-start gap-[10px]">
                  <div className="w-[90px] text-[16px] leading-tight">
                    株 × 評価
                    <br />
                    額
                  </div>
                  <div className="h-[32px] w-[200px] border border-black bg-[#cccccc] px-[10px] flex items-center text-[16px]">
                    ¥ {evalAmount.toLocaleString()}
                  </div>
                </div>

                <div className="mt-[10px] text-[12px] text-gray-700">
                  保存済み：
                  {saved.length === 0 ? (
                    <span>（なし）</span>
                  ) : (
                    <ul className="mt-[4px] list-disc pl-[18px]">
                      {saved.map((s) => (
                        <li key={s.industryId}>
                          {INDUSTRY_LABELS[s.industryId] ?? `Industry ${s.industryId}`}：{s.shares} 株
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="mt-[14px] flex gap-[20px]">
                  <button
                    type="button"
                    onClick={() => nav("/setup")}
                    className="h-[40px] w-[200px] border border-black bg-[#ff0000] text-white text-[18px] font-bold"
                  >
                    終了
                  </button>
                  <button
                    type="button"
                    onClick={onPurchase}
                    className="h-[40px] w-[200px] border border-black bg-[#00ff00] text-black text-[18px] font-bold"
                    disabled={!data || loading}
                  >
                    購入
                  </button>
                </div>

                {loading && <div className="mt-[8px] text-[12px] text-gray-600">読み込み中...</div>}
                {error && <div className="mt-[8px] text-[12px] text-red-600">{error}</div>}
              </div>
            </div>
          </div>

          <div className="h-[815px] w-[1248px] overflow-auto border border-black bg-[#cccccc]">
            <div className="flex-1 min-w-0">
              {data?.news?.issue ? (
                <NewspaperUI issue={data.news.issue} articles={data.news.articles ?? []} />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-[12px] text-black">
                  （読み込み中）
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
