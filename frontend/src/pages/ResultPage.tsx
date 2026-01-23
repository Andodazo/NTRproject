import { useEffect, useMemo, useState } from "react"
import { useNavigate } from "react-router-dom"
import { getResultSummary } from "../lib/api"
import { getScenarioId } from "../lib/storage"

function yen(n: number) {
  const v = Math.round(n)
  return `¥${v.toLocaleString("ja-JP")}`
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

// Advance.post の result 想定（最低限）
type TimePoint = { ym: string; totalAssets: number }
type ResultSummaryResponse = {
  asOfYm?: string
  monthLabel?: string
  comment?: string
  // どちらかで来ても対応
  points?: number[]
  totalAssetsSeries?: TimePoint[]
  totalAssets?: number
}

export default function ResultPage() {
  const nav = useNavigate()
  const scenarioId = getScenarioId()

  const [loading, setLoading] = useState(true)
  const [monthLabel, setMonthLabel] = useState("—")
  const [chartPoints, setChartPoints] = useState<number[]>([])
  const [comment, setComment] = useState("")
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    async function load() {
      try {
        setLoading(true)
        setError(null)

        const res = (await getResultSummary(scenarioId)) as ResultSummaryResponse
        if (!alive) return

        // 月表示
        if (res?.monthLabel) setMonthLabel(res.monthLabel)
        else if (res?.asOfYm) setMonthLabel(res.asOfYm)

        // グラフ
        if (Array.isArray(res?.points) && res.points.length >= 2) {
          setChartPoints(res.points)
        } else if (Array.isArray(res?.totalAssetsSeries) && res.totalAssetsSeries.length >= 2) {
          setChartPoints(res.totalAssetsSeries.map((p) => p.totalAssets))
        } else {
          setChartPoints([])
        }

        // コメント
        if (typeof res?.comment === "string") setComment(res.comment)
      } catch (e: any) {
        if (!alive) return
        setError(e?.message ?? "結果取得に失敗しました")
      } finally {
        if (alive) setLoading(false)
      }
    }
    load()
    return () => {
      alive = false
    }
  }, [scenarioId])

  const total = useMemo(() => {
    if (chartPoints.length >= 1) return Math.round(chartPoints[chartPoints.length - 1] ?? 0)
    return 0
  }, [chartPoints])

  return (
    <div className="min-h-screen bg-white">
      <div className="mx-auto w-[1248px] min-h-[1042px] p-[19px]">
        <div className="border-2 border-black w-full h-full">
          <div className="p-[28px]">
            <div className="text-center text-[28px] font-semibold tracking-wide">{monthLabel} シミュレータ結果</div>

            <div className="mt-[18px] mx-auto w-[700px] border border-black bg-white p-[14px]">
              <div className="h-[240px]">
                {chartPoints.length >= 2 ? (
                  <SimpleChart points={chartPoints} />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-[12px] text-gray-600">（読み込み中）</div>
                )}
              </div>

              <div className="mt-[6px] text-[12px] text-gray-600">現在の所持資産（参考）：{yen(total)}</div>
            </div>

            <div className="mt-[18px] flex items-center justify-center gap-[18px]">
              <div className="w-[520px] border border-black bg-[#ffcc99] p-[16px] text-center whitespace-pre-line text-[16px]">
                {comment}
              </div>
              <div className="h-[56px] w-[56px] rounded-full bg-[#f4b183] border border-black flex items-center justify-center">
                <div className="h-[18px] w-[18px] rounded-full bg-black/20" />
              </div>
            </div>


            <div className="mt-[18px] flex items-center justify-center gap-[120px]">
              <button
                type="button"
                onClick={() => nav("/setup")}
                className="w-[120px] h-[42px] border-2 border-black bg-[#ff0000] text-white font-semibold"
              >
                終了
              </button>
              <button
                type="button"
                onClick={() => nav("/buy")}
                className="w-[120px] h-[42px] border-2 border-black bg-[#00b050] text-white font-semibold"
              >
                次へ
              </button>
            </div>

            {loading && <div className="mt-[8px] text-center text-[12px] text-gray-600">読み込み中...</div>}
          </div>
        </div>
      </div>
    </div>
  )
}
