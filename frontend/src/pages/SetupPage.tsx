// src/pages/SetupPage.tsx
import React, { useMemo, useState } from "react"
import { useNavigate } from "react-router-dom"
import { createScenario } from "../lib/api"
import { setScenarioId, setCurrentYm } from "../lib/storage" // ★追加

const onlyDigits = (s: string) => s.replace(/[^\d]/g, "")
const MIN_YYYYMM = 197702 // ★変更：1977/02
const MAX_YYYYMM = 202601

const clampMin = (value: string, min: number) => {
  if (value === "") return ""
  const n = Number(value)
  if (!Number.isFinite(n)) return ""
  return String(Math.max(min, n))
}

const toYYYYMM = (s: string) => onlyDigits(s).slice(0, 6)

const normalizeYYYYMM = (s: string, min: number, max: number) => {
  if (s === "") return ""
  const d = toYYYYMM(s)
  if (d.length < 6) return d
  let y = Number(d.slice(0, 4))
  let m = Number(d.slice(4, 6))
  if (!Number.isFinite(y) || !Number.isFinite(m)) return d
  if (m < 1) m = 1
  if (m > 12) m = 12
  const fixed = Number(`${String(y).padStart(4, "0")}${String(m).padStart(2, "0")}`)
  return String(Math.min(max, Math.max(min, fixed)))
}

export default function SetupPage() {
  const nav = useNavigate()

  const [initialInvestment, setInitialInvestmentState] = useState<string>("1000000")
  const [startYears, setStartYearsState] = useState<string>("197702") // ★変更（推奨）
  const [monthlyContribution, setMonthlyContributionState] = useState<string>("10000")

  const parsed = useMemo(() => {
    const aStr = onlyDigits(initialInvestment)
    const bStr = toYYYYMM(startYears)
    const cStr = onlyDigits(monthlyContribution)

    const a = Number(aStr)
    const b = Number(bStr)
    const c = Number(cStr)

    const ok =
      aStr !== "" &&
      bStr.length === 6 &&
      cStr !== "" &&
      Number.isFinite(a) &&
      Number.isFinite(b) &&
      Number.isFinite(c) &&
      a >= 10000 &&
      b >= MIN_YYYYMM &&
      b <= MAX_YYYYMM &&
      c >= 0

    return { a, b, c, ok }
  }, [initialInvestment, startYears, monthlyContribution])

  const onStart = async () => {
    if (!parsed.ok) {
      alert("ER008 必須項目が未選択です（または形式/最低値が不正です）")
      return
    }

    const res = await createScenario({
      initialInvestment: parsed.a,
      startYear: parsed.b,
      monthlySaving: parsed.c,
    })

    setScenarioId(res.scenarioId)
    setCurrentYm(res.currentYm) // ★これが無いと buy.init / result.summary が Missing ym で落ちる
    nav("/buy")
  }

  return (
    <div className="min-h-screen w-full bg-white flex justify-center items-start">
      <div className="mt-[40px] border-2 border-black w-[960px] px-[30px] pt-[15px] pb-[30px]">
        <div className="w-full flex justify-center">
          <div className="h-[70px] w-[900px] text-center leading-[70px] text-[54px] italic font-serif text-black">
            News Trend Rating
          </div>
        </div>

        <div className="mt-[25px] w-full flex justify-center">
          <div className="w-[600px] flex flex-col gap-[5px]">
            <div className="h-[50px] text-[30px] leading-[50px] text-black text-center">初期投資額</div>
            <input
              type="text"
              inputMode="numeric"
              pattern="\d*"
              value={initialInvestment}
              onChange={(e) => setInitialInvestmentState(onlyDigits(e.target.value))}
              onBlur={() => setInitialInvestmentState((v) => clampMin(onlyDigits(v), 10000))}
              className="h-[50px] w-[600px] border-2 border-black bg-[#cccccc] text-[25px] px-[12px] outline-none text-center"
            />

            <div className="h-[50px] text-[30px] leading-[50px] text-black text-center">開始年数（YYYYMM）</div>
            <input
              type="text"
              inputMode="numeric"
              pattern="\d*"
              placeholder="YYYYMM"
              value={startYears}
              onChange={(e) => setStartYearsState(toYYYYMM(e.target.value))}
              onBlur={() => setStartYearsState((v) => normalizeYYYYMM(v, MIN_YYYYMM, MAX_YYYYMM))}
              className="h-[50px] w-[600px] border-2 border-black bg-[#cccccc] text-[25px] px-[12px] outline-none text-center"
            />

            <div className="h-[50px] text-[30px] leading-[50px] text-black text-center">月積立額</div>
            <input
              type="text"
              inputMode="numeric"
              pattern="\d*"
              value={monthlyContribution}
              onChange={(e) => setMonthlyContributionState(onlyDigits(e.target.value))}
              onBlur={() => setMonthlyContributionState((v) => clampMin(onlyDigits(v), 0))}
              className="h-[50px] w-[600px] border-2 border-black bg-[#cccccc] text-[25px] px-[12px] outline-none text-center"
            />

            <div className="mt-[15px] w-full flex justify-center">
              <button
                onClick={onStart}
                className="h-[60px] w-[300px] border-2 border-black bg-[#66cc66] text-[35px] font-bold text-white rounded-[4px]"
              >
                スタート
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
