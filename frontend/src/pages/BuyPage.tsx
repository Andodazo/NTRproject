// src/pages/BuyPage.tsx
import { useEffect, useMemo, useState } from "react"
import { useNavigate } from "react-router-dom"
import { NewspaperUI } from "../components/NewspaperUI"
import { newsGenerate } from "../lib/api"
import type { NewsGenerateResponse } from "@/lib/api"

const SAMPLE: NewsGenerateResponse = {
  issue: {
    paperName: "日本経済新聞 (架空)",
    edition: "朝刊",
    publisher: "日本経済新聞社",
    publishDate: "2023-06-01",
    weekdayJa: "木曜",
  },
  articles: [
    {
      id: "a001",
      category: "economy",
      labelJa: "経済",
      importance: 5,
      headline:
        "日経平均、33年ぶり高値更新か 3万1000円台回復、国内景気回復期待で投資意欲高まる",
      body: "（本文省略）",
    },
    {
      id: "a002",
      category: "economy",
      labelJa: "経済",
      importance: 4,
      headline: "円安止まらず140円台へ 物価上昇懸念も輸出企業には追い風",
      body: "（本文省略）",
    },
    {
      id: "a003",
      category: "economy",
      labelJa: "経済",
      importance: 4,
      headline: "日銀、大規模金融緩和維持へ 植田総裁、当面は政策変更に慎重姿勢",
      body: "（本文省略）",
    },
    {
      id: "a006",
      category: "world",
      labelJa: "国際",
      importance: 3,
      headline: "米、インフレ抑制に注力 利上げ継続か停止か市場が神経質",
      body: "（本文省略）",
    },
    {
      id: "a010",
      category: "culture",
      labelJa: "文化",
      importance: 1,
      headline: "生成AIアート展が盛況 デジタルクリエイティブの可能性拡大",
      body: "（本文省略）",
    },
  ],
}

export default function BuyPage() {
  const nav = useNavigate()

  // 画面左のダミー（後でAPIに差替え）
  const totalAssets = 4000
  const [industryName, setIndustryName] = useState("小売")
  const [shares, setShares] = useState(0)

  const unitPrice = 0
  const evalAmount = shares * unitPrice

  const [news, setNews] = useState<NewsGenerateResponse>(SAMPLE)

  useEffect(() => {
    // backendが生きてきたらここで取得（失敗したらSAMPLE）
    ;(async () => {
      try {
        const data = await newsGenerate({ scenarioId: 1, ym: "2023-06", industryId: "retail" })
        setNews(data)
      } catch {
        setNews(SAMPLE)
      }
    })()
  }, [])

  const cashText = useMemo(() => `¥ ${totalAssets.toLocaleString()}`, [totalAssets])

  return (
    <div className="min-h-screen bg-white p-[10px]">
      <div className="border border-black p-[10px]">
        <div className="flex gap-[10px] items-start">
          {/* 左カラム（高さ固定＋縦スクロール） */}
          <div className="w-[425px] h-[815px] pr-[6px]">
            {/* ここに今の左UI全部そのまま */}
            <div className="w-[425px]">
              {/* 株価推移 */}
              <div className="border border-black p-[10px]">
                <div className="text-[18px] font-bold">株価推移（参考）</div>

                <div className="mt-[10px] h-[300px] border border-black bg-white flex items-center justify-center text-[12px] text-black">
                  （グラフは後で差し替え）
                </div>

                <div className="mt-[8px] text-[12px] text-black">
                  ※ backendに株価履歴APIが揃ったら、ここを実データに差し替えます。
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
                  銘柄：{industryName}　¥ {unitPrice}　+0.00%　0株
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
                    value={industryName}
                    onChange={(e) => setIndustryName(e.target.value)}
                  >
                    <option>IT・通信</option>
                    <option>食料品</option>
                    <option>不動産業</option>
                    <option>小売業</option>
                    <option>石油・石炭製品</option>
                  </select>

                  <button className="h-[46px] w-[46px] border-2 border-black bg-[#2f75ff] text-white text-[16px] font-bold">
                    保存
                  </button>
                </div>

                {/* 株数 */}
                <div className="mt-[10px] flex items-center gap-[10px]">
                  <div className="w-[90px] text-[16px]">株数</div>
                  <input
                    type="number"
                    className="h-[50px] w-[200px] border border-black bg-[#cccccc] px-[10px] text-[18px]"
                    value={shares}
                    onChange={(e) => setShares(Number(e.target.value))}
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
                    onClick={() => nav("/result")}
                    className="h-[40px] w-[200px] border border-black bg-[#00ff00] text-black text-[18px] font-bold"
                  >
                    購入
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* 右カラム（新聞：縦横スクロール） */}
          <div className="h-[815px] w-[1248px] overflow-auto border border-black bg-[#cccccc]">
            <div className="flex-1 min-w-0">
              <NewspaperUI issue={news.issue} articles={news.articles} />
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
