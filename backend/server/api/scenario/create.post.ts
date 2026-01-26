// backend/server/api/scenario/create.post.ts
import mysql from "mysql2/promise"
import { defineEventHandler, readBody, createError } from "h3"

type Body = {
  initialInvestment: number
  startYear: number       // YYYYMM (例 198401)
  monthlySaving: number
}

export default defineEventHandler(async (event) => {
  const body = await readBody<Body>(event).catch(() => null)

  if (!body) throw createError({ statusCode: 400, message: "Missing body" })

  const initialInvestment = Number(body.initialInvestment)
  const startYear = Number(body.startYear)
  const monthlySaving = Number(body.monthlySaving)

  if (!Number.isFinite(initialInvestment) || initialInvestment <= 0) {
    throw createError({ statusCode: 400, message: "initialInvestment is invalid" })
  }
  if (!Number.isFinite(startYear) || String(startYear).length !== 6) {
    throw createError({ statusCode: 400, message: "startYear is invalid (YYYYMM)" })
  }
  if (!Number.isFinite(monthlySaving) || monthlySaving < 0) {
    throw createError({ statusCode: 400, message: "monthlySaving is invalid" })
  }

  const userId = 1 // 単一ユーザー運用なら固定でOK

  const dbConfig = {
    host: process.env.MYSQL_HOST || "db",
    port: Number(process.env.MYSQL_PORT_INTERNAL || "3306"),
    user: process.env.MYSQL_USER || "ntr",
    password: process.env.MYSQL_PASSWORD || "ntrpass",
    database: process.env.MYSQL_DATABASE || "ntr",
  }

  let conn: mysql.Connection | null = null
  try {
    conn = await mysql.createConnection(dbConfig)

    const [rows] = await conn.execute<any[]>(
      "SELECT MAX(scenario_id) as maxId FROM scenario_trn"
    )
    const nextId = Number(rows?.[0]?.maxId ?? 0) + 1

    await conn.execute(
      `INSERT INTO scenario_trn
        (scenario_id, user_id, years_start, initial_investment, monthly_savings_amount)
       VALUES (?, ?, ?, ?, ?)`,
      [nextId, userId, startYear, initialInvestment, monthlySaving]
    )

    return {
      scenarioId: nextId,
      currentYm: toYmString(startYear), // "YYYY-MM"
    }
  } catch (e: any) {
    console.error("[scenario/create] error", e)
    throw createError({ statusCode: 500, message: e?.message ?? "Server Error" })
  } finally {
    if (conn) await conn.end().catch(() => {})
  }
})

function toYmString(ym: number) {
  const y = Math.floor(ym / 100)
  const m = String(ym % 100).padStart(2, "0")
  return `${y}-${m}`
}
