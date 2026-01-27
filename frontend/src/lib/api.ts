// src/lib/api.ts
import { advancePost } from "./advance"
import { getCurrentYm, getScenarioId, setCurrentYm } from "./storage"

type MaybeEnvelope<T> = T | { ok: boolean; data?: T; error?: any; message?: string } | any

function unwrap<T>(x: MaybeEnvelope<T>): T {
  if (x && typeof x === "object" && "ok" in x) {
    if (x.ok && "data" in x) return (x.data as T) ?? (x as any)
    if ("data" in x && x.data != null) return x.data as T
    return x as any
  }
  return x as T
}

async function parseJsonOrText(res: Response) {
  const text = await res.text().catch(() => "")
  try {
    return text ? JSON.parse(text) : null
  } catch {
    return text
  }
}

function requireScenarioId(scenarioId?: number) {
  const sid = scenarioId ?? getScenarioId()
  if (!Number.isFinite(sid) || sid <= 0) {
    throw new Error("scenarioId がありません（localStorage の ntr_scenarioId を確認）")
  }
  return sid
}

function requireYm(ym?: string) {
  const v = ym ?? getCurrentYm()
  const d = String(v ?? "").replace(/[^\d]/g, "")
  if (d.length !== 6) {
    throw new Error('ym がありません（localStorage の ntr_currentYm が "YYYY-MM" になってるか確認）')
  }
  const y = d.slice(0, 4)
  const m = d.slice(4, 6)
  return `${y}-${m}`
}

// buy.init 用：ym だけ拾う
function pickYmFromInit(x: any): string | null {
  const candidates = [x?.ym, x?.data?.ym]
  const s = candidates.find((v) => typeof v === "string") as string | undefined
  return s ?? null
}

// buy.commit 用：nextYm だけ拾う
function pickNextYmFromCommit(x: any): string | null {
  const candidates = [x?.nextYm, x?.data?.nextYm]
  const s = candidates.find((v) => typeof v === "string") as string | undefined
  return s ?? null
}

// ---- SetupPage ----
export async function createScenario(req: {
  initialInvestment: number
  startYear: number // YYYYMM
  monthlySaving: number
}): Promise<{ scenarioId: number; currentYm: string }> {
  const res = await fetch("/api/scenario/create", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(req),
  })

  const data = await parseJsonOrText(res)
  if (!res.ok) {
    throw new Error(typeof data === "string" ? data : JSON.stringify(data, null, 2))
  }

  // Setup→Buyで必須
  try {
    const cy = (data as any)?.currentYm
    if (typeof cy === "string" && cy) setCurrentYm(cy)
  } catch {}

  return data as { scenarioId: number; currentYm: string }
}

// ---- BuyPage ----
export async function buyInit(req: { scenarioId?: number; ym?: string }) {
  const scenarioId = requireScenarioId(req.scenarioId)
  const ym = requireYm(req.ym)

  const raw = await advancePost<any>({
    action: "buy.init",
    scenarioId,
    ym,
  })

  const data = unwrap<any>(raw)

  // ✅ buy.init は当月ymだけ保存する（nextYmを拾わない）
  const serverYm = pickYmFromInit(data)
  if (serverYm) setCurrentYm(serverYm)

  return data
}

export async function buyCommit(req: {
  scenarioId?: number
  ym?: string
  orders: Array<{ industryId: number; shares: number }>
}): Promise<{ nextYm: string }> {
  const scenarioId = requireScenarioId(req.scenarioId)
  const ym = requireYm(req.ym)

  const raw = await advancePost<any>({
    action: "buy.commit",
    scenarioId,
    ym,
    payload: { orders: req.orders },
  })

  const data = unwrap<any>(raw)

  // ✅ buy.commit は nextYm を返すだけ（ここでcurrentYmを進めない）
  const nextYm = pickNextYmFromCommit(data)
  if (!nextYm) throw new Error("buy.commit のレスポンスに nextYm がありません")

  return { nextYm }
}

// ---- ResultPage ----
export async function getResultSummary(req?: { scenarioId?: number; ym?: string }) {
  const sid = requireScenarioId(req?.scenarioId)
  const ym = requireYm(req?.ym)

  const raw = await advancePost<any>({
    action: "result.summary",
    scenarioId: sid,
    ym,
  })

  return unwrap(raw)
}
