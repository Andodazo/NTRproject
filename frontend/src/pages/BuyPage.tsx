// src/pages/BuyPage.tsx
import { useEffect, useMemo, useState } from "react"
import { getIndustries, getMonthlyNews, buyStock, type Industry, type NewsIssue } from "../lib/api"
import { Newspaper } from "../components/Newspaper"

// 必要なら storage.ts と合わせて差し替えてOK（今は仮）
const getScenarioId = () => Number(localStorage.getItem("scenarioId") || "1")
const getYm = () => localStorage.getItem("ym") || "202601"

const yen = (n: number) =>
  "¥ " + (Number.isFinite(n) ? Math.floor(n).toLocaleString("ja-JP") : "0")

export default function BuyPage() {
  const scenarioId = useMemo(() => getScenarioId(), [])
  const ym = useMemo(() => getYm(), [])

  const [industries, setIndustries] = useState<Industry[]>([])
  const [industryId, setIndustryId] = useState<number>(2) // 小売デフォルト想定
  const [shares, setShares] = useState<number>(0)

  // 表示用（本来はAPIから来る）
  const [totalAsset, setTotalAsset] = useState<number>(4000)
  const [unitPriceText, setUnitPriceText] = useState<string>("銘柄：小売  ¥ 0  +0.00%  0株")
  const [evalAmount, setEvalAmount] = useState<number>(0)

  const [news, setNews] = useState<NewsIssue | null>(null)

  const selectedIndustryName =
    industries.find((x) => x.industryId === industryId)?.industryName ?? "小売"

  // 初期ロード
  useEffect(() => {
    ;(async () => {
      const list = await getIndustries()
      setIndustries(list)
      if (list.length > 0 && !list.some((x) => x.industryId === industryId)) {
        setIndustryId(list[0].industryId)
      }
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // 保存(=業界決定) でニュースを更新する想定（UIイメージの「保存」）
  const onSaveIndustry = async () => {
    const issue = await getMonthlyNews({ scenarioId, ym, industryId })
    setNews(issue)

    // ここは本来「1株当たりの株価」をAPIから取得して表示
    setUnitPriceText(`銘柄：${selectedIndustryName}  ¥ 0  +0.00%  0株`)
    setEvalAmount(0)
  }

  const onBuy = async () => {
    if (!Number.isFinite(shares) || shares <= 0) return
    const res = await buyStock({ scenarioId, industryId, shares, ym })
    if (res.totalAsset != null) setTotalAsset(res.totalAsset)
  }

  const onExit = () => {
    // ここは要件に合わせて遷移（例：/result や /setup）
    window.location.href = "/"
  }

  return (
    <div className="mx-auto max-w-[1600px] p-6">
      <div className="grid grid-cols-[460px_1fr] gap-6">
        {/* 左側 */}
        <div className="border border-black bg-white">
          {/* 株価推移（参考） */}
          <div className="p-4">
            <div className="text-[16px] font-bold">株価推移（参考）</div>
            <div className="mt-2 border border-black bg-white p-2">
              <div className="flex h-[220px] items-center justify-center text-[12px]">
                （グラフは後で差し替え）
              </div>
            </div>
            <div className="mt-2 text-[13px]">
              ※ backendに株価履歴APIが揃ったら、ここを実データに差し替えます。
            </div>
          </div>

          {/* 現在の総資産額 */}
          <div className="px-4">
            <div className="text-[16px] font-bold">現在の総資産額</div>
            <div className="mt-2 w-[340px] border border-black bg-[#d9d9d9] px-3 py-2 text-[20px] font-bold">
              {yen(totalAsset)}
            </div>
          </div>

          {/* 1株当たりの株価 */}
          <div className="mt-4 px-4">
            <div className="text-[16px] font-bold">1株当たりの株価</div>
            <div className="mt-2 w-[360px] border border-black bg-[#d9d9d9] px-3 py-2 text-[14px]">
              {unitPriceText}
            </div>
          </div>

          {/* 区切り線 */}
          <div className="mt-4 border-t border-black" />

          {/* 購入内容 */}
          <div className="px-4 py-4">
            <div className="text-[16px] font-bold">購入内容</div>

            {/* 業界名 + 保存 */}
            <div className="mt-4 flex items-center gap-3">
              <div className="w-[70px] text-[14px] font-bold">業界名</div>
              <select
                className="h-[34px] w-[230px] border border-black bg-[#d9d9d9] px-2 text-[14px]"
                value={industryId}
                onChange={(e) => setIndustryId(Number(e.target.value))}
              >
                {industries.map((x) => (
                  <option key={x.industryId} value={x.industryId}>
                    {x.industryName}
                  </option>
                ))}
              </select>

              <button
                className="h-[44px] w-[56px] border border-black bg-[#00b0f0] text-[14px] font-bold text-white"
                onClick={onSaveIndustry}
              >
                保存
              </button>
            </div>

            {/* 株数 */}
            <div className="mt-4 flex items-center gap-3">
              <div className="w-[70px] text-[14px] font-bold">株数</div>
              <input
                className="h-[50px] w-[200px] border border-black bg-[#d9d9d9] px-3 text-[16px]"
                type="number"
                value={shares}
                min={0}
                onChange={(e) => setShares(Number(e.target.value))}
              />
            </div>

            {/* 株×評価額 */}
            <div className="mt-4 flex items-center gap-3">
              <div className="w-[70px] text-[14px] font-bold leading-tight">
                株 × 評価
                <br />
                額
              </div>
              <div className="h-[28px] w-[200px] border border-black bg-[#d9d9d9] px-3 py-1 text-[14px]">
                {yen(evalAmount)}
              </div>
            </div>

            {/* ボタン */}
            <div className="mt-6 flex gap-6">
              <button
                className="h-[38px] w-[200px] border border-black bg-[#ff0000] text-[16px] font-bold text-white"
                onClick={onExit}
              >
                終了
              </button>
              <button
                className="h-[38px] w-[200px] border border-black bg-[#00ff00] text-[16px] font-bold text-black"
                onClick={onBuy}
              >
                購入
              </button>
            </div>
          </div>
        </div>

        {/* 右側：新聞 */}
        <div className="min-h-[720px]">
          <Newspaper issue={news} />
        </div>
      </div>
    </div>
  )
}
