import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { fetchResultSummary, fetchResultTimeseries } from '../lib/api'
import type { ResultSummary, TimePoint } from '../types/domain'
// styles are imported globally in src/main.tsx

const yen = (n: number) =>
  new Intl.NumberFormat('ja-JP', { style: 'currency', currency: 'JPY' }).format(
    Math.round(n)
  )

function AreaChart({ points }: { points: TimePoint[] }) {
  // Simple SVG area chart (no dependency).
  const w = 1000
  const h = 520
  const pad = 50
  const xs = points.map((_, i) => i)
  const ys = points.map((p) => p.totalAssets)

  const xMin = 0
  const xMax = Math.max(1, xs.length - 1)
  const yMin = 0
  const yMax = Math.max(1, ...ys)

  const xScale = (x: number) => pad + (x / xMax) * (w - pad * 2)
  const yScale = (y: number) => h - pad - (y / yMax) * (h - pad * 2)

  const d = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xScale(i)} ${yScale(p.totalAssets)}`)
    .join(' ')

  const area = `${d} L ${xScale(xMax)} ${yScale(0)} L ${xScale(0)} ${yScale(0)} Z`

  const last = points[points.length - 1]

  return (
    <div className="result-chart">
      <svg width={w} height={h} role="img" aria-label="資産推移">
        {/* axes */}
        <line x1={pad} y1={h - pad} x2={w - pad} y2={h - pad} stroke="#111" />
        <line x1={pad} y1={pad} x2={pad} y2={h - pad} stroke="#111" />

        {/* area + line */}
        <path d={area} fill="#d9d9d9" stroke="none" />
        <path d={d} fill="none" stroke="#111" strokeWidth={3} />

        {/* last point */}
        <circle
          cx={xScale(xMax)}
          cy={yScale(last.totalAssets)}
          r={6}
          fill="#111"
        />

        {/* y labels */}
        {[
          { t: 0, y: 0 },
          { t: Math.round(yMax / 2), y: Math.round(yMax / 2) },
          { t: yMax, y: yMax },
        ].map((it) => (
          <g key={it.t}>
            <line
              x1={pad - 6}
              y1={yScale(it.y)}
              x2={pad}
              y2={yScale(it.y)}
              stroke="#111"
            />
            <text
              x={pad - 10}
              y={yScale(it.y) + 5}
              fontSize={14}
              textAnchor="end"
              fill="#111"
            >
              {Math.round(it.t / 10000) * 10000}
            </text>
          </g>
        ))}

        {/* x labels (first/last) */}
        <text x={pad} y={h - pad + 24} fontSize={14} fill="#111">
          {points[0]?.ym ?? ''}
        </text>
        <text
          x={w - pad}
          y={h - pad + 24}
          fontSize={14}
          textAnchor="end"
          fill="#111"
        >
          {last?.ym ?? ''}
        </text>
      </svg>
    </div>
  )
}

export default function ResultPage() {
  const nav = useNavigate()
  const [summary, setSummary] = useState<ResultSummary | null>(null)
  const [series, setSeries] = useState<TimePoint[] | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        setLoading(true)
        setError(null)
        const [s, ts] = await Promise.all([
          fetchResultSummary().catch(() => null),
          fetchResultTimeseries().catch(() => null),
        ])
        if (!alive) return
        setSummary(s)
        setSeries(ts)
      } catch (e: any) {
        if (!alive) return
        setError(e?.message ?? '読み込みに失敗しました')
      } finally {
        if (!alive) return
        setLoading(false)
      }
    })()
    return () => {
      alive = false
    }
  }, [])

  const latest = useMemo(() => {
    const last = series?.[series.length - 1]
    return {
      ym: last?.ym ?? '—',
      totalAssets: last?.totalAssets ?? 0,
    }
  }, [series])

  return (
    <div className="result-screen">
      <div className="result-stage">
        <div className="result-title">シミュレーション結果</div>

        <div className="result-main">
          <div className="result-frame">
            {loading ? (
              <div className="result-loading">読み込み中…</div>
            ) : error ? (
              <div className="result-error">{error}</div>
            ) : series && series.length > 1 ? (
              <AreaChart points={series} />
            ) : (
              <div className="result-loading">データがありません</div>
            )}

            <div className="result-caption">
              <div>最終月: {latest.ym}</div>
              <div>最終資産: {yen(latest.totalAssets)}</div>
            </div>
          </div>

          <div className="result-note">
            <div className="result-note-title">コメント</div>
            <div className="result-note-body">
              {summary?.comment ??
                'ここにGeminiからの総評コメントが表示されます。（バックエンド連携後に反映）'}
            </div>
          </div>
        </div>

        <div className="result-actions">
          <button className="btn-red" onClick={() => nav('/setup')}>
            終了
          </button>
          <button className="btn-green" onClick={() => nav('/buy')}>
            資産配分へ戻る
          </button>
        </div>
      </div>
    </div>
  )
}
