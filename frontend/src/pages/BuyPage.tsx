// src/pages/BuyPage.tsx
import { useEffect, useMemo, useState } from "react"
import { useNavigate } from "react-router-dom"
import { NewspaperUI } from "../components/NewspaperUI"
import { buyCommit, buyInit } from "../lib/api"
import { getScenarioId } from "../lib/storage"

// ---- Advance.post から返ってくる想定の最小型（モックではなく“契約”）----
type NewsIssue = {
  paperName: string
  edition: string
  publisher: string
  publishDate: string
  weekdayJa: string
}

type NewsImage = {
  slot?: 1 | 2 | 3 | 4
  contentType?: string
  base64?: string
}

type NewsArticle = {
  id: string
  category?: string
  labelJa?: string
  importance: number
  headline: string
  body: string
  image?: NewsImage
}

type BuyInitIndustry = {
  industryId: number
  industryName: string
  currentPrice: number
  changeRate: number
  holdings: number
  series: number[] // 折れ線グラフ用（その業界の株価推移）
}

type BuyInitResponse = {
  scenarioId: number
  ym: string
  totalAssets: number
  industries: BuyInitIndustry[]
  news: {
    issue: NewsIssue
    articles: NewsArticle[]
  }
}

function onlyDigits(s: string) {
  return (s ?? "").replace(/[^\d]/g, "")
}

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

export default function BuyPage() {
  const nav = useNavigate()
  const scenarioId = getScenarioId()

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [data, setData] = useState<BuyInitResponse | null>(null)

  const [industryId, setIndustryId] = useState<number>(2) // デフォルト小売
  const [sharesText, setSharesText] = useState<string>("0")
  type SavedOrder = { industryId: number; shares: number }

  const [saved, setSaved] = useState<SavedOrder[]>([])

  useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        setLoading(true)
        setError(null)
        const res = (await buyInit({ scenarioId })) as BuyInitResponse
        if (!alive) return
        setData(res)

        const first = res.industries?.[0]
        if (first) setIndustryId(first.industryId)
      } catch (e: any) {
        if (!alive) return
        setError(e?.message ?? "Buy 初期取得に失敗しました")
      } finally {
        if (alive) setLoading(false)
      }
    })()
    return () => {
      alive = false
    }
  }, [scenarioId])

  const selected = useMemo(() => {
    const list = data?.industries ?? []
    return list.find((x) => x.industryId === industryId) ?? list[0] ?? null
  }, [data, industryId])

  const totalAssets = data?.totalAssets ?? 0
  const cashText = useMemo(() => `¥ ${totalAssets.toLocaleString()}`, [totalAssets])

  const shares = useMemo(() => {
    const n = Number(onlyDigits(sharesText))
    return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0
  }, [sharesText])

  const unitPrice = selected?.currentPrice ?? 0
  const evalAmount = shares * unitPrice
  const onSave = () => {
    if (!data) return
    const id = selected?.industryId ?? industryId
    const qty = shares

    // 0株は保存しない（必要なら許可に変更OK）
    if (qty <= 0) {
      setError("株数を入力してください")
      return
    }

    setError(null)

    // ✅ 同じ業界があれば「上書き」する版（分かりやすい）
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

      // ✅ saved を全部まとめて送る
      await buyCommit({
        scenarioId: data.scenarioId,
        ym: data.ym,
        // backend 側が orders を受け取る想定
        orders: saved,
      })

      // 購入できたらクリア
      setSaved([])
      setSharesText("0")

      nav("/result")
    } catch {
      // 画面に詳細を出さない
      setError("購入に失敗しました")
    }
  }


  return (
    <div className="min-h-screen bg-white p-[10px]">
      <div className="border border-black p-[10px]">
        <div className="flex gap-[10px] items-start">
          {/* 左カラム */}
          <div className="w-[425px] h-[815px] pr-[6px]">
            <div className="w-[425px]">
              {/* 株価推移 */}
              <div className="border border-black p-[10px]">
                <div className="text-[18px] font-bold">株価推移（参考）</div>

                <div className="mt-[10px] h-[300px] border border-black bg-white flex items-center justify-center text-[12px] text-black">
                  {selected && selected.series.length >= 2 ? (
                    <div className="w-full h-full p-[8px]">
                      <SimpleChart points={selected.series} />
                    </div>
                  ) : (
                    <>（読み込み中）</>
                  )}
                </div>
              </div>

              {/* 総資産 */}
              <div className="mt-[10px]">
                <div className="text-[18px]">現在の総資産額</div>
                <div className="mt-[6px] h-[40px] w-[340px] border border-black bg-[#cccccc] px-[10px] flex items-center text-[24px] font-bold">
                  {cashText}
                </div>
              </div>

              {/* 1株当たり */}
              <div className="mt-[10px]">
                <div className="text-[18px]">1株当たりの株価</div>
                <div className="mt-[6px] h-[32px] w-[340px] border border-black bg-[#cccccc] px-[10px] flex items-center text-[14px]">
                  銘柄：{selected?.industryName ?? "―"}　¥ {unitPrice}　{selected ? `${selected.changeRate}%` : "0%"}　{selected?.holdings ?? 0}株
                </div>
              </div>

              <div className="mt-[10px] border-t border-black" />

              {/* 購入内容 */}
              <div className="mt-[10px]">
                <div className="text-[18px] font-bold">購入内容</div>

                {/* 業界名 + 保存 */}
                <div className="mt-[10px] flex items-center gap-[10px]">
                  <div className="w-[90px] text-[16px]">業界名</div>

                  <select
                    className="h-[34px] w-[240px] border border-black bg-[#cccccc] px-[10px] text-[16px]"
                    value={industryId}
                    onChange={(e) => setIndustryId(Number(e.target.value))}
                    disabled={!data}
                  >
                    {(data?.industries ?? []).map((it) => (
                      <option key={it.industryId} value={it.industryId}>
                        {it.industryName}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    className="h-[46px] w-[46px] border-2 border-black bg-[#2f75ff] text-white text-[16px] font-bold"
                    onClick={onSave}
                  >
                    保存
                  </button>
                </div>

                {/* 株数 */}
                <div className="mt-[10px] flex items-center gap-[10px]">
                  <div className="w-[90px] text-[16px]">株数</div>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="\d*"
                    className="h-[50px] w-[200px] border border-black bg-[#cccccc] px-[10px] text-[18px]"
                    value={sharesText}
                    onChange={(e) => setSharesText(onlyDigits(e.target.value))}
                    disabled={!data}
                  />
                </div>

                {/* 株×評価額 */}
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

                {/* ボタン */}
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
                    disabled={!data}
                  >
                    購入
                  </button>
                </div>

                {loading && <div className="mt-[8px] text-[12px] text-gray-600">読み込み中...</div>}
              </div>
            </div>
          </div>

          {/* 右カラム（新聞） */}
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
