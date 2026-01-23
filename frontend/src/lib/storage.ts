// src/lib/storage.ts
const KEY_SCENARIO_ID = "scenarioId";

export function setScenarioId(id: number) {
  localStorage.setItem(KEY_SCENARIO_ID, String(id));
}

export function getScenarioId(): number | null {
  const v = localStorage.getItem(KEY_SCENARIO_ID);
  if (!v) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}
