// src/pages/SetupPage.tsx
import React, { useMemo, useState } from "react"
import { useNavigate } from "react-router-dom"
import { createScenario } from "../lib/api"
import { setScenarioId } from "../lib/storage"

export default function SetupPage() {
  const nav = useNavigate()

  const [initialInvestment, setInitialInvestmentState] = useState<string>("")
  const [startYears, setStartYearsState] = useState<string>("")
  const [monthlyContribution, setMonthlyContributionState] = useState<string>("")

  const parsed = useMemo(() => {
    const a = Number(initialInvestment)
    const b = Number(startYears)
    const c = Number(monthlyContribution)
    return {
      a,
      b,
      c,
      ok:
        initialInvestment !== "" &&
        startYears !== "" &&
        monthlyContribution !== "" &&
        Number.isFinite(a) &&
        Number.isFinite(b) &&
        Number.isFinite(c),
    }
  }, [initialInvestment, startYears, monthlyContribution])

  const onStart = async () => {
    // 定義書: 必須未入力はエラー
    if (!parsed.ok) {
      alert("ER008 必須項目が未選択です")
      return
    }

    // 0以下などの細かい制約が定義書にあるならここで合わせる
    // (例) if (parsed.a <= 0 || parsed.b <= 0 || parsed.c < 0) ...

    const res = await createScenario({
      initialInvestmentYen: parsed.a,
      startYear: parsed.b,
      monthlySavingYen: parsed.c,
    })

    setScenarioId(res.scenarioId)
    nav("/buy")
  }

  return (
    <div className="min-h-screen w-full bg-white flex justify-center items-start">
      {/* 画面上部から40px */}
      <div className="mt-[40px] border-2 border-black w-[960px] px-[30px] pt-[15px] pb-[30px]">
        {/* タイトル：高さ70 / 幅900 / font 54 / 中央 */}
        <div className="w-full flex justify-center">
          <div className="h-[70px] w-[900px] text-center leading-[70px] text-[54px] italic font-serif text-black">
            News Trend Rating
          </div>
        </div>

        {/* 入力ブロック：幅600、各要素の間は5px */}
        <div className="mt-[25px] w-full flex justify-center">
          <div className="w-[600px] flex flex-col gap-[5px]">
            {/* 初期投資額（ラベル：font30 高さ50） */}
            <div className="h-[50px] text-[30px] leading-[50px] text-black">
              初期投資額
            </div>
            <input
              type="number"
              inputMode="numeric"
              value={initialInvestment}
              onChange={(e) => setInitialInvestmentState(e.target.value)}
              className="h-[50px] w-[600px] border-2 border-black bg-[#cccccc] text-[25px] px-[12px] outline-none"
            />

            {/* 開始年数 */}
            <div className="h-[50px] text-[30px] leading-[50px] text-black">
              開始年数
            </div>
            <input
              type="number"
              inputMode="numeric"
              value={startYears}
              onChange={(e) => setStartYearsState(e.target.value)}
              className="h-[50px] w-[600px] border-2 border-black bg-[#cccccc] text-[25px] px-[12px] outline-none"
            />

            {/* 月積立額 */}
            <div className="h-[50px] text-[30px] leading-[50px] text-black">
              月積立額
            </div>
            <input
              type="number"
              inputMode="numeric"
              value={monthlyContribution}
              onChange={(e) => setMonthlyContributionState(e.target.value)}
              className="h-[50px] w-[600px] border-2 border-black bg-[#cccccc] text-[25px] px-[12px] outline-none"
            />

            {/* ボタン：上から15px / 300x60 / font35 / bg #66cc66 / 枠2px */}
            <div className="mt-[15px] w-full flex justify-center">
              <button
                onClick={onStart}
                className="h-[60px] w-[300px] border-2 border-black bg-[#66cc66] text-[35px] font-bold text-white rounded-[4px]"
              >
                開始
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
