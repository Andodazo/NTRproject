import mysql from "mysql2/promise";
import { defineEventHandler, getQuery } from "h3";

// =========================================================
// 型
// =========================================================
type ErrorLevel = "Info" | "Warning" | "Error" | "Critical";

interface ErrorInfo {
  id: string; // ER006 / ER014 / ER010
  level: ErrorLevel;
  text: string;
}

interface PortfolioSnapshot {
  ym: string;
  cash: number;
  stockValue: number;
  totalAsset: number;
}

interface PortfolioResponse {
  ok: boolean;
  data?: {
    userId: number;
    scenarioId: number;
    snapshots: PortfolioSnapshot[];
    debug: any;
  };
  error?: ErrorInfo;
  debug?: any; // エラー時の開発者向け情報
}

// =========================================================
// util
// =========================================================
function makeRequestId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function buildError(id: string, level: ErrorLevel, text: string): ErrorInfo {
  return { id, level, text };
}

function isMysqlError(e: any) {
  return !!e && (e.code || e.sqlState || e.sqlMessage);
}

// =========================================================
// handler
// =========================================================
export default defineEventHandler<Promise<PortfolioResponse>>(async (event) => {
  const requestId = makeRequestId();
  const tag = `[portfolio][${requestId}]`;

  // 入力はそのまま受ける（入力チェックはフロント側想定）
  const q = getQuery(event);

  const userId = Number(q.userId);
  const scenarioId = Number(q.scenarioId);
  const fromYm = q.fromYm ? String(q.fromYm) : null;
  const toYm = q.toYm ? String(q.toYm) : null;
  let limitMonths = q.limitMonths ? Number(q.limitMonths) : 120;

  // limitMonths が変でもバックは落とさない
  if (!Number.isFinite(limitMonths) || limitMonths <= 0) limitMonths = 120;

  console.log(tag, "START", {
    userId,
    scenarioId,
    fromYm,
    toYm,
    limitMonths,
    rawQuery: q,
  });

  const host = process.env.MYSQL_HOST || "db";
  const port = Number(process.env.MYSQL_PORT_INTERNAL || "3306");
  const user = process.env.MYSQL_USER || "ntr";
  const password = process.env.MYSQL_PASSWORD || "ntrpass";
  const database = process.env.MYSQL_DATABASE || "ntr";

  console.log(tag, "DB ENV", { host, port, user, database });

  const baseDebug = {
    requestId,
    query: { userId, scenarioId, fromYm, toYm, limitMonths },
  };

  let conn: mysql.Connection | null = null;

  try {
    // ==============================
    // DB接続
    // ==============================
    console.log(tag, "DB CONNECT...");
    conn = await mysql.createConnection({ host, port, user, password, database });
    console.log(tag, "DB CONNECT OK");

    // ==============================
    // シナリオ取得
    // ==============================
    console.log(tag, "SQL scenario_trn...");
    const [scenarioRows] = await conn.execute<any[]>(
      `
      SELECT
        years_start,
        initial_investment,
        monthly_savings_amount
      FROM scenario_trn
      WHERE user_id = ? AND scenario_id = ?
      `,
      [userId, scenarioId]
    );
    console.log(tag, "SQL scenario_trn DONE", { count: scenarioRows.length });

    if (!scenarioRows.length) {
      console.log(tag, "ER014 scenario not found");
      return {
        ok: false,
        error: buildError("ER014", "Info", "対象データが存在しません。"),
        debug: {
          ...baseDebug,
          where: "scenario_trn",
          detail: "scenario not found",
        },
      };
    }

    const scenario = scenarioRows[0];
    const yearsStart = String(scenario.years_start);
    const initialInvestment = Number(scenario.initial_investment);
    const monthlySavings = Number(scenario.monthly_savings_amount);

    console.log(tag, "SCENARIO", {
      yearsStart,
      initialInvestment,
      monthlySavings,
    });

    // ==============================
    // 株価 & 保有データ取得
    // ==============================
    const calcStartYm = yearsStart;

    const params: any[] = [userId, scenarioId, calcStartYm];
    let toYmClause = "";
    if (toYm) {
      toYmClause = " AND p.years <= ? ";
      params.push(toYm);
    }

    console.log(tag, "SQL prices + holdings...", { calcStartYm, toYm });

    const [rows] = await conn.execute<any[]>(
      `
      SELECT
        p.years          AS ym,
        p.industry_id    AS industryId,
        p.stock_price    AS price,
        h.number_shares  AS shares
      FROM stock_price_monthly_mst p
      LEFT JOIN user_log_trn h
        ON h.user_id = ?
       AND h.scenario_id = ?
       AND h.years = p.years
       AND h.industry_id = p.industry_id
      WHERE p.years >= ?
        ${toYmClause}
        AND p.industry_id <> 1
      ORDER BY p.years, p.industry_id
      `,
      params
    );

    console.log(tag, "SQL prices DONE", { rows: rows.length });

    if (!rows.length) {
      console.log(tag, "ER014 stock price rows not found", { calcStartYm, toYm });
      return {
        ok: false,
        error: buildError("ER014", "Info", "対象データが存在しません。"),
        debug: {
          ...baseDebug,
          where: "stock_price_monthly_mst",
          detail: "stock price not found in range",
          calcStartYm,
          toYm,
        },
      };
    }

    // ==============================
    // ymごとにグルーピング
    // ==============================
    const byYm = new Map<string, any[]>();
    for (const r of rows) {
      const ym = String(r.ym);
      if (!byYm.has(ym)) byYm.set(ym, []);
      byYm.get(ym)!.push(r);
    }
    const ymsAll = Array.from(byYm.keys()).sort();

    console.log(tag, "YM RANGE", {
      first: ymsAll[0],
      last: ymsAll[ymsAll.length - 1],
      months: ymsAll.length,
    });

    // ==============================
    // 資産計算
    // ==============================
    let cash = initialInvestment;
    const prevShares = new Map<number, number>();
    const snapshotsAll: PortfolioSnapshot[] = [];

    console.log(tag, "CALC START", { cash });

    for (const ym of ymsAll) {
      // 月初積立
      cash += monthlySavings;

      let stockValue = 0;

      for (const r of byYm.get(ym)!) {
        const industryId = Number(r.industryId);
        const price = Number(r.price);

        const prev = prevShares.get(industryId) ?? 0;
        const cur = r.shares == null ? prev : Number(r.shares);

        // 差分で反映（売却を作らなくても落ちない）
        const delta = cur - prev;
        cash -= delta * price;

        stockValue += cur * price;
        prevShares.set(industryId, cur);
      }

      snapshotsAll.push({
        ym,
        cash: Math.round(cash),
        stockValue: Math.round(stockValue),
        totalAsset: Math.round(cash + stockValue),
      });
    }

    console.log(tag, "CALC DONE", { snapshotsAll: snapshotsAll.length });

    // ==============================
    // 返却範囲のフィルタ
    // ==============================
    let snapshots = snapshotsAll;
    if (fromYm) snapshots = snapshots.filter((s) => s.ym >= fromYm);
    if (toYm) snapshots = snapshots.filter((s) => s.ym <= toYm);
    snapshots = snapshots.slice(-limitMonths);

    console.log(tag, "RETURN RANGE", {
      returnedFirst: snapshots[0]?.ym,
      returnedLast: snapshots[snapshots.length - 1]?.ym,
      returnedMonths: snapshots.length,
    });

    const res: PortfolioResponse = {
      ok: true,
      data: {
        userId,
        scenarioId,
        snapshots,
        debug: {
          ...baseDebug,
          scenarioRow: {
            years_start: yearsStart,
            initial_investment: initialInvestment,
            monthly_savings_amount: monthlySavings,
          },
          calcRange: {
            first: ymsAll[0],
            last: ymsAll[ymsAll.length - 1],
            months: ymsAll.length,
          },
          returnedRange: {
            first: snapshots[0]?.ym,
            last: snapshots[snapshots.length - 1]?.ym,
            months: snapshots.length,
          },
        },
      },
    };

    console.log(tag, "END OK");
    return res;
  } catch (e: any) {
    // DB関連エラー
    if (isMysqlError(e)) {
      console.error(tag, "ER006 mysql error", {
        code: e.code,
        sqlState: e.sqlState,
        sqlMessage: e.sqlMessage,
        message: e.message,
      });

      return {
        ok: false,
        error: buildError("ER006", "Error", "データベースからの取得に失敗しました。"),
        debug: {
          ...baseDebug,
          where: "mysql",
          code: e.code,
          sqlState: e.sqlState,
          sqlMessage: e.sqlMessage,
          message: e.message,
        },
      };
    }

    // 想定外
    console.error(tag, "ER010 unexpected error", {
      name: e?.name,
      message: e?.message,
    });

    return {
      ok: false,
      error: buildError("ER010", "Critical", "不明なエラーが発生しました。"),
      debug: {
        ...baseDebug,
        where: "unexpected",
        name: e?.name,
        message: e?.message,
      },
    };
  } finally {
    if (conn) {
      console.log(tag, "DB CLOSE");
      try {
        await conn.end();
      } catch {
        // ignore
      }
    }
  }
});
