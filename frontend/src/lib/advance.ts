// src/lib/advance.ts
export type AdvanceAction =
  | "scenario.create"
  | "buy.init"
  | "buy.commit"
  | "result.summary"

export type AdvanceRequest = {
  action: AdvanceAction
  scenarioId?: number
  ym?: string
  payload?: Record<string, any>
}

function baseUrl() {
  const env = (import.meta as any).env ?? {}
  const base = String(env.VITE_ADVANCE_BASE_URL ?? "")
  // 未設定ならフロントの /api/advance（Vite proxy前提）
  return base || ""
}

export async function advancePost<T>(req: AdvanceRequest): Promise<T> {
  const url = `${baseUrl()}/api/advance` || "/api/advance"

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(req),
  })

  const text = await res.text().catch(() => "")
  let data: any
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    data = text
  }

  if (!res.ok) {
    throw new Error(
      `Advance HTTP ${res.status}: ${
        typeof data === "string" ? data : JSON.stringify(data, null, 2)
      }`
    )
  }

  return data as T
}
