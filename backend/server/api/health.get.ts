export default defineEventHandler(() => {
  return { ok: true, service: "ntr-backend", ts: new Date().toISOString() }
})
