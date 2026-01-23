import { useEffect, useMemo, useState } from "react"
import { useNavigate } from "react-router-dom"
import { getResultSummary } from "../lib/api"
import { getScenarioId } from "../lib/storage"

function yen(n: number) {
  const v = Math.round(n)
  return `¥${v.toLocaleString("ja-JP")}`
}

function SimpleChart({ points }: { points: number[] }) {
  // points: 0..N values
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
      {/* grid */}
      {Array.from({ length: 6 }).map((_, i) => {
        const y = (h / 5) * i
        return (
          <line
            key={i}
            x1={0}
            y1={y}
            x2={w}
            y2={y}
            stroke="#e5e7eb"
            strokeWidth={1}
          />
        )
      })}
      <path d={d} fill="none" stroke="#1f4e79" strokeWidth={3} />
    </svg>
  )
}

export default function ResultPage() {
  const nav = useNavigate()
  const scenarioId = getScenarioId()

  const [loading, setLoading] = useState(true)
  const [monthLabel, setMonthLabel] = useState("○月")
  const [chartPoints, setChartPoints] = useState<number[]>([1, 2, 2.5, 3.2, 4.5])
  const [comment, setComment] = useState("簡単なコメント\n(反省補足/誉め言葉)")
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    async function load() {
      try {
        setLoading(true)
        setError(null)
        // バックエンドが未実装でも画面が崩れないように、失敗時はサンプルを表示
        const res = await getResultSummary(scenarioId)
        if (!alive) return
        if (res?.monthLabel) setMonthLabel(res.monthLabel)
        if (Array.isArray(res?.points) && res.points.length >= 2) setChartPoints(res.points)
        if (typeof res?.comment === "string" && res.comment.trim()) setComment(res.comment)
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
    const last = chartPoints[chartPoints.length - 1] ?? 0
    return Math.round(last * 100000)
  }, [chartPoints])

  return (
    <div className="min-h-screen bg-white">
      <div className="mx-auto w-[1248px] min-h-[1042px] p-[19px]">
        <div className="border-2 border-black w-full h-full">
          <div className="p-[28px]">
            <div className="text-center text-[28px] font-semibold tracking-wide">
              {monthLabel} シミュレータ結果
            </div>

            <div className="mt-[18px] mx-auto w-[700px] border border-black bg-white p-[14px]">
              <div className="h-[240px]">
                <SimpleChart points={chartPoints} />
              </div>
              <div className="mt-[10px] text-[12px] text-gray-600">
                ※ グラフはサンプル表示です（要：実データ連携）
              </div>
              <div className="mt-[4px] text-[12px] text-gray-600">
                現在の所持資産（参考）：{yen(total)}
              </div>
            </div>

            <div className="mt-[18px] flex items-center justify-center gap-[18px]">
              <div className="w-[520px] border border-black bg-[#ffcc99] p-[16px] text-center whitespace-pre-line text-[16px]">
                {comment}
              </div>
              <div className="h-[56px] w-[56px] rounded-full bg-[#f4b183] border border-black flex items-center justify-center">
                <div className="h-[18px] w-[18px] rounded-full bg-black/20" />
              </div>
            </div>

            {error && (
              <div className="mt-[10px] text-center text-[12px] text-red-600">{error}</div>
            )}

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

            {loading && (
              <div className="mt-[8px] text-center text-[12px] text-gray-600">読み込み中...</div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
