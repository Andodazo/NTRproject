import type { Industry, ResultSummary, Scenario, TimePoint } from "../types/domain";

// ------------------------------------------------------------
// Mock backend (frontend-only)
// - Used when VITE_ADVANCE_BASE_URL is not set.
// - Persists state in localStorage.
// ------------------------------------------------------------

type ScenarioState = {
  id: number;
  currentYm: string; // YYYY-MM
  initialInvestment: number;
  startYears: number;
  monthlyContribution: number;
  cash: number;
  holdings: Record<number, number>; // industryId -> shares
};

const LS_KEY = "ntr_mock_scenario_v2";

function safeParse<T>(s: string | null): T | null {
  if (!s) return null;
  try {
    return JSON.parse(s) as T;
  } catch {
    return null;
  }
}

function readState(): ScenarioState | null {
  return safeParse<ScenarioState>(localStorage.getItem(LS_KEY));
}

export function writeScenario(state: ScenarioState) {
  localStorage.setItem(LS_KEY, JSON.stringify(state));
}

function nowYm(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

function ymToIndex(ym: string): number {
  const [yy, mm] = ym.split("-").map((v) => Number(v));
  return yy * 12 + (mm - 1);
}

function addMonths(ym: string, delta: number): string {
  const idx = ymToIndex(ym) + delta;
  const y = Math.floor(idx / 12);
  const m = (idx % 12) + 1;
  return `${y}-${String(m).padStart(2, "0")}`;
}

// Deterministic pseudo price for mock
function priceAt(industryId: number, ym: string): number {
  const base = 100 + ((industryId * 37) % 80); // 100..179
  const t = ymToIndex(ym);
  const wobble = Math.round(18 * Math.sin((t + industryId) * 0.7) + 10 * Math.cos((t + industryId) * 0.35));
  return Math.max(10, base + wobble);
}

const INDUSTRY_MST: Array<{ industryId: number; industryName: string }> = [
  { industryId: 2, industryName: "小売" },
  { industryId: 3, industryName: "IT・通信" },
  { industryId: 4, industryName: "銀行" },
  { industryId: 5, industryName: "自動車" },
  { industryId: 6, industryName: "医薬品" },
  { industryId: 7, industryName: "食品" },
  { industryId: 8, industryName: "エネルギー" },
  { industryId: 9, industryName: "不動産" }
];

export function listIndustries(): Industry[] {
  const s = readState();
  const ym = s?.currentYm ?? nowYm();
  return INDUSTRY_MST.map((it) => {
    const p = priceAt(it.industryId, ym);
    const prev = priceAt(it.industryId, addMonths(ym, -1));
    const changeRate = prev === 0 ? 0 : Math.round(((p - prev) / prev) * 1000) / 10; // 0.1%
    return { industryId: it.industryId, industryName: it.industryName, currentPrice: p, changeRate } as Industry;
  });
}

export function getOrCreateScenario(req: { initialInvestment: number; startYears: number; monthlyContribution: number; currentYm: string }): Scenario {
  const existing = readState();
  if (existing && existing.currentYm === req.currentYm) {
    return { scenarioId: existing.id, currentYm: existing.currentYm } as Scenario;
  }

  const id = Date.now();
  const st: ScenarioState = {
    id,
    currentYm: req.currentYm || nowYm(),
    initialInvestment: Math.max(0, Math.floor(req.initialInvestment || 0)),
    startYears: Math.max(0, Math.floor(req.startYears || 0)),
    monthlyContribution: Math.max(0, Math.floor(req.monthlyContribution || 0)),
    cash: Math.max(0, Math.floor(req.initialInvestment || 0)),
    holdings: {}
  };
  writeScenario(st);
  return { scenarioId: st.id, currentYm: st.currentYm } as Scenario;
}

export function readScenario(scenarioId: number, currentYm: string): ScenarioState {
  const s = readState();
  if (!s || s.id !== scenarioId) {
    // Create a minimal default if missing (dev convenience)
    const st: ScenarioState = {
      id: scenarioId || Date.now(),
      currentYm: currentYm || nowYm(),
      initialInvestment: 4000,
      startYears: 3,
      monthlyContribution: 0,
      cash: 4000,
      holdings: {}
    };
    writeScenario(st);
    return st;
  }

  // Keep YM in sync (so mock prices shift when page passes currentYm)
  if (currentYm && s.currentYm !== currentYm) {
    s.currentYm = currentYm;
    writeScenario(s);
  }
  return s;
}

export function mutateBuy(req: { scenarioId: number; currentYm: string; industryId: number; shares: number }) {
  const s = readScenario(req.scenarioId, req.currentYm);

  const shares = Math.max(0, Math.floor(req.shares || 0));
  const price = priceAt(req.industryId, s.currentYm);
  const cost = price * shares;

  const beforeCash = s.cash;
  const afterCash = beforeCash - cost;

  // For now, allow negative to show UI behaviour; clamp if you want strict.
  s.cash = afterCash;
  s.holdings[req.industryId] = (s.holdings[req.industryId] || 0) + shares;
  writeScenario(s);

  return {
    ok: true,
    industryId: req.industryId,
    currentPrice: price,
    shares,
    purchasedValue: cost,
    beforeCash,
    afterCash,
    holdings: s.holdings
  };
}

function buildTotalAssetsSeries(s: ScenarioState, inds: Industry[]): TimePoint[] {
  const months = Math.max(1, s.startYears * 12);
  const startYm = addMonths(s.currentYm, -(months - 1));

  const series: TimePoint[] = [];
  for (let i = 0; i < months; i++) {
    const ym = addMonths(startYm, i);
    let stockValue = 0;
    for (const ind of inds) {
      const sh = s.holdings[ind.industryId] || 0;
      stockValue += sh * priceAt(ind.industryId, ym);
    }
    // Simple model: cash stays constant (no monthly contribution applied in mock)
    const total = s.cash + stockValue;
    series.push({ ym, totalAssets: total } as TimePoint);
  }
  return series;
}

export function buildResultSummary(scenarioId: number, currentYm: string): ResultSummary {
  const s = readScenario(scenarioId, currentYm);
  const inds = listIndustries();

  const series = buildTotalAssetsSeries(s, inds);
  const latest = series[series.length - 1];

  let stockValue = 0;
  const holdings = Object.entries(s.holdings).map(([k, v]) => {
    const industryId = Number(k);
    const shares = Number(v);
    const ind = inds.find((x) => x.industryId === industryId);
    const currentPrice = ind ? ind.currentPrice : priceAt(industryId, s.currentYm);
    const value = shares * currentPrice;
    stockValue += value;
    return {
      industryId,
      industryName: ind ? ind.industryName : `業種${industryId}`,
      shares,
      currentPrice,
      value
    };
  });

  const totalAssets = s.cash + stockValue;
  const principal = Math.max(0, s.initialInvestment);

  return {
    scenarioId: s.id,
    asOfYm: s.currentYm,
    principal,
    cash: s.cash,
    stockValue,
    totalAssets,
    totalAssetsSeries: series,
    holdings
  } as ResultSummary;
}
