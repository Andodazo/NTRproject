// src/pages/ResultPage.tsx
import { useEffect, useMemo, useState } from "react"
import { useNavigate } from "react-router-dom"
import { getResultSummary } from "../lib/api"
import { getScenarioId, getCurrentYm, setCurrentYm } from "../lib/storage"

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

function normalizeYmLabel(ym: string) {
  const d = String(ym ?? "").replace(/[^\d]/g, "")
  if (d.length === 6) return `${d.slice(0, 4)}-${d.slice(4, 6)}`
  if (d.length === 8) return `${d.slice(0, 4)}-${d.slice(4, 6)}`
  return ym || "—"
}

// "YYYY-MM" or "YYYYMM" -> YYYYMM(int)
function ymToInt(ym: string): number {
  return Number(String(ym ?? "").replace(/[^\d]/g, ""))
}
function intToYmStr(ymInt: number): string {
  const y = Math.floor(ymInt / 100)
  const m = String(ymInt % 100).padStart(2, "0")
  return `${y}-${m}`
}
function nextYm(ym: string): string {
  const n = ymToInt(ym)
  if (!Number.isFinite(n) || n <= 0) return ym
  const y = Math.floor(n / 100)
  const m = n % 100
  const next = m >= 12 ? (y + 1) * 100 + 1 : n + 1
  return intToYmStr(next)
}

// ★ Buy→Resultへ「当月」を渡すキー
const RESULT_YM_KEY = "ntr_resultYm"
// ★ Buyで保存した「ニュース解説コメント」を渡すキー
const RESULT_NEWS_COMMENT_KEY = "ntr_resultNewsComment"

// ✅ error形のレスポンス判定（advancePostが握りつぶして返すケースも検知）
function isErrorEnvelope(x: any): boolean {
  if (!x || typeof x !== "object") return false
  if (x.error === true) return true
  if (typeof x.statusCode === "number" && x.statusCode >= 400) return true
  if (typeof x.statusMessage === "string" && x.statusMessage) return true
  if ("ok" in x && x.ok === false) return true
  return false
}

// ✅ comment をどんな形でも拾う（result.summary 側のフォールバック用）
function pickCommentText(raw: any): string {
  const cands = [
    raw?.comment,
    raw?.comment?.text,
    raw?.data?.comment,
    raw?.data?.comment?.text,
    raw?.marketComment,
    raw?.marketComment?.text,
    raw?.commentary,
    raw?.commentary?.text,
    raw?.news?.comment?.text,
    raw?.data?.news?.comment?.text,
  ]

  const s = cands.find((v) => typeof v === "string" && v.trim().length > 0) as string | undefined
  return s?.trim() ?? ""
}

export default function ResultPage() {
  const nav = useNavigate()

  const [loading, setLoading] = useState(true)
  const [monthLabel, setMonthLabel] = useState("—")
  const [chartPoints, setChartPoints] = useState<number[]>([])
  const [comment, setComment] = useState("")
  const [error, setError] = useState<string | null>(null)

  // デバッグ表示（URLに ?debug=1）
  const debugMode = useMemo(() => {
    try {
      const u = new URL(window.location.href)
      return u.searchParams.get("debug") === "1"
    } catch {
      return false
    }
  }, [])

  const [debugJson, setDebugJson] = useState<string>("")

  useEffect(() => {
    let alive = true

    async function load() {
      try {
        setLoading(true)
        setError(null)
        setDebugJson("")

        const scenarioId = getScenarioId()
        if (!scenarioId) {
          setError("scenarioId が見つかりません。Setup からやり直してください。")
          setLoading(false)
          return
        }

        // ★ Result表示は「当月」を優先。なければ currentYm
        const ymForResult = sessionStorage.getItem(RESULT_YM_KEY) || getCurrentYm()

        // ★ まず「Buyから渡されたニュース解説コメント」を最優先で拾う
        const passedNewsComment = sessionStorage.getItem(RESULT_NEWS_COMMENT_KEY) || ""

        const raw = await getResultSummary({ scenarioId, ym: ymForResult })
        if (!alive) return

        if (isErrorEnvelope(raw)) {
          const msg =
            typeof raw?.message === "string"
              ? raw.message
              : typeof raw?.statusMessage === "string"
                ? raw.statusMessage
                : "結果取得に失敗しました（エラー応答）"
          throw new Error(msg)
        }

        // ---- 見出し ----
        const asOfYm = typeof raw?.asOfYm === "string" ? raw.asOfYm : ymForResult
        const monthLabelStr = typeof raw?.monthLabel === "string" ? raw.monthLabel : normalizeYmLabel(asOfYm)
        setMonthLabel(`${monthLabelStr} シミュレータ結果`)

        // ---- グラフ ----
        const pts = Array.isArray(raw?.points) ? raw.points.map((n: any) => Number(n) || 0) : []
        setChartPoints(pts.length >= 2 ? pts : [])

        // ---- コメント ----
        // ★ 最優先：Buyで保存したニュース解説コメント
        if (passedNewsComment.trim()) {
          setComment(passedNewsComment.trim())
        } else {
          // フォールバック：result.summary の comment
          const c = pickCommentText(raw)
          if (c) {
            setComment(c)
          } else {
            setComment("（コメントがレスポンスに見つかりませんでした）")
            if (debugMode) {
              try {
                setDebugJson(JSON.stringify(raw, null, 2))
              } catch {
                setDebugJson(String(raw))
              }
            }
          }
        }

        // ★ 次へ（Buy）では「次月」を表示したいので currentYm を next に進める
        if (asOfYm) setCurrentYm(nextYm(String(asOfYm)))

        // 使い終わったら削除
        sessionStorage.removeItem(RESULT_YM_KEY)
        sessionStorage.removeItem(RESULT_NEWS_COMMENT_KEY)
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
  }, [debugMode])

  const total = useMemo(() => {
    if (chartPoints.length >= 1) return Math.round(chartPoints[chartPoints.length - 1] ?? 0)
    return 0
  }, [chartPoints])

  return (
    <div className="min-h-screen bg-white">
      <div className="mx-auto w-[1248px] min-h-[1042px] p-[19px]">
        <div className="border-2 border-black w-full h-full">
          <div className="p-[28px]">
            <div className="text-center text-[28px] font-semibold tracking-wide">{monthLabel}</div>

            <div className="mt-[18px] mx-auto w-[700px] border border-black bg-white p-[14px]">
              <div className="h-[240px]">
                {chartPoints.length >= 2 ? (
                  <SimpleChart points={chartPoints} />
                ) : loading ? (
                  <div className="w-full h-full flex items-center justify-center text-[12px] text-gray-600">
                    （読み込み中）
                  </div>
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-[12px] text-gray-600">
                    （グラフデータがありません）
                  </div>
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

            {debugMode && debugJson && (
              <div className="mt-[14px] mx-auto w-[900px] border border-black bg-white p-[10px] text-[12px] whitespace-pre-wrap">
                <div className="font-bold mb-[6px]">DEBUG: result.summary raw</div>
                {debugJson}
              </div>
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
                disabled={!!error}
                title={error ?? ""}
              >
                次へ
              </button>
            </div>

            {loading && <div className="mt-[8px] text-center text-[12px] text-gray-600">読み込み中...</div>}

            {error && <div className="mt-[10px] text-center text-[12px] text-red-600 whitespace-pre-wrap">{error}</div>}
          </div>
        </div>
      </div>
    </div>
  )
}
