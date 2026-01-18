import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
// styles are imported globally in src/main.tsx

import { buyStock, fetchIndustries, fetchResultSummary } from "../lib/api";
import { getScenarioId } from "../lib/storage";
import type { Industry, ResultSummary } from "../types/domain";

const yen = (n: number) =>
  new Intl.NumberFormat("ja-JP", { style: "currency", currency: "JPY" }).format(
    Math.round(n || 0)
  );

function pseudoSeries(seed: number, n = 14) {
  // Deterministic simple series for the chart area (until backend provides history)
  let x = (seed % 2147483647) || 1;
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    x = (x * 48271) % 2147483647;
    out.push(x / 2147483647);
  }
  return out;
}

export default function BuyPage() {
  const nav = useNavigate();
  const scenarioId = getScenarioId() ?? 1;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [industries, setIndustries] = useState<Industry[]>([]);
  const [summary, setSummary] = useState<ResultSummary | null>(null);

  const [selectedIndustryId, setSelectedIndustryId] = useState<number | null>(null);
  const [buyShares, setBuyShares] = useState<number>(0);
  const [buying, setBuying] = useState(false);

  const refresh = async () => {
    setLoading(true);
    setError(null);
    try {
      const [inds, sum] = await Promise.all([
        fetchIndustries(),
        fetchResultSummary(scenarioId),
      ]);
      // cash industry_id=1 は購入対象ではない
      const filtered = (inds ?? []).filter((x) => x.industry_id !== 1);
      setIndustries(filtered);
      setSummary(sum);

      // 初期選択
      if (filtered.length > 0) {
        setSelectedIndustryId((prev) => prev ?? filtered[0].industry_id);
      }
    } catch (e: any) {
      setError(e?.message ?? String(e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectedIndustry = useMemo(() => {
    if (selectedIndustryId == null) return null;
    return industries.find((x) => x.industry_id === selectedIndustryId) ?? null;
  }, [industries, selectedIndustryId]);

  const selectedRow = useMemo(() => {
    if (selectedIndustryId == null) return null;
    const rows = summary?.rows ?? [];
    return rows.find((r) => r.industry_id === selectedIndustryId) ?? null;
  }, [summary, selectedIndustryId]);

  const price = selectedRow?.price ?? 0;
  const ownedShares = selectedRow?.shares ?? 0;
  const ownedValue = price * ownedShares;
  const cost = price * (buyShares || 0);
  const cash = summary?.cash ?? 0;
  const cashAfter = cash - cost;

  const chartSeries = useMemo(() => {
    // Until a real history endpoint exists, draw a deterministic series.
    const seed = (selectedIndustryId ?? 1) * 1337 + Math.round(price || 0);
    const series = pseudoSeries(seed, 14);
    // lift it a bit with price so it feels different per industry
    const base = Math.max(1, price || 1);
    return series.map((v, i) => base * (0.85 + v * 0.3) + i * base * 0.01);
  }, [selectedIndustryId, price]);

  const onBuy = async () => {
    if (!selectedIndustryId) return;
    const shares = Math.floor(buyShares || 0);
    if (!Number.isFinite(shares) || shares <= 0) return;
    if (cost > cash) {
      setError("現金が不足しています。");
      return;
    }

    setBuying(true);
    setError(null);
    try {
      await buyStock(scenarioId, [{ industry_id: selectedIndustryId, shares }]);
      setBuyShares(0);
      await refresh();
    } catch (e: any) {
      setError(e?.message ?? String(e));
    } finally {
      setBuying(false);
    }
  };

  const onSaveDraft = () => {
    // 画面定義書の「保存」ボタン（バックエンド未実装でもUIを成立させるため、
    // フロント側で選択内容を一時保存します）
    try {
      localStorage.setItem(
        "ntr.buyDraft",
        JSON.stringify({ industry_id: selectedIndustryId, shares: buyShares })
      );
    } catch {
      // ignore
    }
  };

  return (
    <div className="buyPage">
      <div className="buyFrame">
        <div className="buyGrid">
          {/* Left */}
          <section className="buyLeftPanel">
            <div className="buyChartTitle">株価推移（参考）</div>
            <div className="buyChartBox" aria-label="chart">
              <svg viewBox="0 0 300 120" width="100%" height="120" role="img">
                <polyline
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  points={chartSeries
                    .map((v, i, arr) => {
                      const x = (i / (arr.length - 1)) * 300;
                      const min = Math.min(...arr);
                      const max = Math.max(...arr);
                      const t = max === min ? 0.5 : (v - min) / (max - min);
                      const y = 110 - t * 90;
                      return `${x.toFixed(2)},${y.toFixed(2)}`;
                    })
                    .join(" ")}
                />
              </svg>
            </div>
            <div className="buyHint">※ backendに株価履歴APIが揃ったら、ここを実データに差し替えます。</div>

            <div className="buyLabel">現在の総資産額</div>
            <div className="buyBar">{yen(summary?.totalAssets ?? 0)}</div>

            <div className="buyLabel">1株当たりの株価</div>
            <div className="buyBar buyBarSplit">
              <span className="buyBarSymbol">銘柄：{selectedIndustry?.industry_name ?? "-"}</span>
              <span className="buyBarRight">
                <span>{yen(price)}</span>
                <span className="buyBarDelta">+0.00%</span>
                <span>{ownedShares.toLocaleString()}株</span>
              </span>
            </div>

            <div className="buyDivider" />

            <div className="buyPurchaseTitle">購入内容</div>
            <div className="buyPurchaseGrid">
              <div className="buyFields">
                <div className="buyFieldRow">
                  <label>業界名</label>
                  <select
                    value={selectedIndustryId ?? ""}
                    onChange={(e) => setSelectedIndustryId(Number(e.target.value))}
                    disabled={loading || industries.length === 0}
                  >
                    {industries.map((i) => (
                      <option key={i.industry_id} value={i.industry_id}>
                        {i.industry_name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="buyFieldRow">
                  <label>株数</label>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={buyShares}
                    onChange={(e) =>
                      setBuyShares(Math.max(0, Math.floor(Number(e.target.value) || 0)))
                    }
                    disabled={loading || buying}
                  />
                </div>

                <div className="buyFieldRow">
                  <label>株 × 評価額</label>
                  <div className="buyBar">{yen(cost)}</div>
                </div>
              </div>

              <button className="buySaveBtn" onClick={onSaveDraft} disabled={loading || buying}>
                保存
              </button>
            </div>

            {error && <div className="buyError">{error}</div>}
            {loading && <div className="buyHint">読み込み中...</div>}

            <div className="buyActions">
              <button className="buyEndBtn" onClick={() => nav("/result")}>
                終了
              </button>
              <button
                className="buyBuyBtn"
                onClick={onBuy}
                disabled={loading || buying || !selectedIndustryId || buyShares <= 0 || cashAfter < 0}
              >
                {buying ? "購入中..." : "購入"}
              </button>
            </div>
          </section>

          {/* Right */}
          <section className="buyRightPanel">
            <div className="newsHeader">
              <div className="newsBadge">NEWS</div>
              <div className="newsTitle">
                {selectedIndustry?.industry_name ?? "業種"} に関するニュース（サンプル）
              </div>
            </div>
            <div className="newsBody">
              <div className="newsPlaceholder" aria-label="ニュース未取得">
                <svg
                  className="newsIcon"
                  viewBox="0 0 240 180"
                  role="img"
                  aria-hidden="true"
                >
                  <rect x="18" y="18" width="204" height="144" rx="6" ry="6" />
                  <rect x="34" y="36" width="90" height="90" rx="6" ry="6" />
                  <rect x="34" y="134" width="188" height="12" rx="2" ry="2" />

                  <rect x="132" y="40" width="76" height="10" rx="2" ry="2" />
                  <rect x="132" y="58" width="76" height="10" rx="2" ry="2" />
                  <rect x="132" y="76" width="76" height="10" rx="2" ry="2" />
                  <rect x="132" y="94" width="66" height="10" rx="2" ry="2" />
                  <rect x="132" y="112" width="76" height="10" rx="2" ry="2" />
                </svg>
              </div>
              <p className="newsNote">
                ※ ここは後でバックエンド（Gemini/ニュース取得）から本文を受け取って表示する想定です。
              </p>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
