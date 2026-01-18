import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { createScenario } from '../lib/api'
import { saveScenarioDraft, setScenarioId } from '../lib/storage'
// styles are imported globally in src/main.tsx

type FormState = {
  initialInvestment: number
  startYears: number
  monthlyContribution: number
}

const clampInt = (v: string, fallback: number) => {
  const n = Number(v)
  if (!Number.isFinite(n)) return fallback
  return Math.max(0, Math.floor(n))
}

export default function SetupPage() {
  const nav = useNavigate()

  // 画面定義(A-001)に合わせ、初期設定は3項目のみ
  const [form, setForm] = useState<FormState>({
    initialInvestment: 1000000,
    startYears: 10,
    monthlyContribution: 30000
  })
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const canSubmit = useMemo(() => {
    return (
      form.initialInvestment >= 0 &&
      form.startYears > 0 &&
      form.monthlyContribution >= 0
    )
  }, [form])

  const onStart = async () => {
    setError(null)
    if (!canSubmit || submitting) return
    setSubmitting(true)
    try {
      // 既存DB/バックエンド前提のため、フロントは入力を送るだけ
      const scenario = await createScenario({
        initialInvestment: form.initialInvestment,
        startYears: form.startYears,
        monthlyContribution: form.monthlyContribution
      })
      // 以降の画面で使うので保持
      setScenarioId(String(scenario.scenarioId))
      saveScenarioDraft({
        initialInvestment: form.initialInvestment,
        startYears: form.startYears,
        monthlyContribution: form.monthlyContribution
      })
      nav('/buy')
    } catch (e: any) {
      setError(e?.message ?? '初期設定の保存に失敗しました')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="setup-screen">
      <div className="setup-box" role="main" aria-label="初期設定">
        <div className="setup-title">News Trend Rating</div>

        <div className="setup-form">
          <div className="setup-row">
            <div className="setup-label">初期投資額</div>
            <input
              className="setup-input"
              type="number"
              inputMode="numeric"
              min={0}
              value={form.initialInvestment}
              onChange={(e) =>
                setForm((p) => ({
                  ...p,
                  initialInvestment: clampInt(e.target.value, p.initialInvestment)
                }))
              }
            />
          </div>

          <div className="setup-row">
            <div className="setup-label">開始年数</div>
            <input
              className="setup-input"
              type="number"
              inputMode="numeric"
              min={1}
              value={form.startYears}
              onChange={(e) =>
                setForm((p) => ({
                  ...p,
                  startYears: Math.max(1, clampInt(e.target.value, p.startYears))
                }))
              }
            />
          </div>

          <div className="setup-row">
            <div className="setup-label">月積立額</div>
            <input
              className="setup-input"
              type="number"
              inputMode="numeric"
              min={0}
              value={form.monthlyContribution}
              onChange={(e) =>
                setForm((p) => ({
                  ...p,
                  monthlyContribution: clampInt(
                    e.target.value,
                    p.monthlyContribution
                  )
                }))
              }
            />
          </div>
        </div>

        {error && <div className="setup-error">{error}</div>}

        <div className="setup-actions">
          <button
            className="setup-start"
            onClick={onStart}
            disabled={!canSubmit || submitting}
          >
            開始
          </button>
        </div>
      </div>
    </div>
  )
}
