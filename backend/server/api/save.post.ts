import mysql from "mysql2/promise";
import { defineEventHandler, readBody } from "h3";

// ==============================
// 型
// ==============================
type ErrorLevel = "Info" | "Warning" | "Error" | "Critical";

interface ErrorInfo {
  id: string; // ER006 / ER010
  level: ErrorLevel;
  text: string;
}

type SaveRow = {
  years: string;          // "201202" みたいな YYYYMM
  industryId: number;     // 1=現金, 2..=業界
  numberShares: number;   // 現金の場合は「金額」をここに入れる運用でもOK
};

type SaveBody = {
  userId: number;
  scenarioId: number;
  rows: SaveRow[];
};

type ApiResponse = {
  ok: boolean;
  data?: {
    userId: number;
    scenarioId: number;
    saved: number;
  };
  error?: ErrorInfo;
  debug?: any;
};

// ==============================
// util
// ==============================
function makeRequestId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function buildError(id: string, level: ErrorLevel, text: string): ErrorInfo {
  return { id, level, text };
}

function isMysqlError(e: any) {
  return !!e && (e.code || e.sqlState || e.sqlMessage);
}

// ==============================
// handler
// ==============================
export default defineEventHandler<Promise<ApiResponse>>(async (event) => {
  const requestId = makeRequestId();
  const tag = `[user-log][${requestId}]`;

  const host = process.env.MYSQL_HOST || "db";
  const port = Number(process.env.MYSQL_PORT_INTERNAL || "3306");
  const user = process.env.MYSQL_USER || "ntr";
  const password = process.env.MYSQL_PASSWORD || "ntrpass";
  const database = process.env.MYSQL_DATABASE || "ntr";

  let conn: mysql.Connection | null = null;

  try {
    const body = (await readBody(event)) as Partial<SaveBody>;

    const userId = Number(body.userId);
    const scenarioId = Number(body.scenarioId);
    const rows = Array.isArray(body.rows) ? body.rows : [];

    console.log(tag, "START", { userId, scenarioId, rowsCount: rows.length });

    // 入力チェックはフロント想定でも、バックは落とさない
    if (!Number.isFinite(userId) || !Number.isFinite(scenarioId) || rows.length === 0) {
      console.log(tag, "NOOP (invalid or empty body)", { body });
      return {
        ok: true,
        data: { userId: userId || 0, scenarioId: scenarioId || 0, saved: 0 },
      };
    }

    console.log(tag, "DB CONNECT...", { host, port, user, database });
    conn = await mysql.createConnection({ host, port, user, password, database });
    console.log(tag, "DB CONNECT OK");

    // トランザクション開始
    await conn.beginTransaction();
    console.log(tag, "TX BEGIN");

    let saved = 0;

    // ★確実に動く方式：DELETE → INSERT（ユニーク制約が無くても壊れない）
    // ※ユニーク制約があるなら ON DUPLICATE KEY UPDATE の方が速いけど、
    // 仕様が確定してない段階ではこの方式が安全。

    /*
    テストサンプル
          {
        "userId": 1,
        "scenarioId": 1,
        "rows": [ 
          { "years": "201204", "industryId": 2, "numberShares": 10 }
        ]
      }
        ※rowsで送らないと実行できない
    */
    for (const r of rows) {
      const years = String(r.years ?? "");
      const industryId = Number(r.industryId);
      const numberShares = Number(r.numberShares);

      if (!years || !Number.isFinite(industryId) || !Number.isFinite(numberShares)) continue;

      console.log(tag, "SAVE ROW", { years, industryId, numberShares });

      await conn.execute(
        `
        DELETE FROM user_log_trn
        WHERE user_id = ? AND scenario_id = ? AND years = ? AND industry_id = ?
        `,
        [userId, scenarioId, years, industryId]
      );

      await conn.execute(
        `
        INSERT INTO user_log_trn (industry_id, user_id, scenario_id, years, number_shares)
        VALUES (?, ?, ?, ?, ?)
        `,
        [industryId, userId, scenarioId, years, numberShares]
      );

      saved += 1;
    }

    await conn.commit();
    console.log(tag, "TX COMMIT", { saved });

    return {
      ok: true,
      data: { userId, scenarioId, saved },
    };
  } catch (e: any) {
    // 可能ならロールバック
    if (conn) {
      try {
        await conn.rollback();
        console.log(tag, "TX ROLLBACK");
      } catch {
        // ignore
      }
    }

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
          requestId,
          where: "mysql",
          code: e.code,
          sqlState: e.sqlState,
          sqlMessage: e.sqlMessage,
          message: e.message,
        },
      };
    }

    console.error(tag, "ER010 unexpected error", { name: e?.name, message: e?.message });

    return {
      ok: false,
      error: buildError("ER010", "Critical", "不明なエラーが発生しました。"),
      debug: { requestId, where: "unexpected", name: e?.name, message: e?.message },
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
