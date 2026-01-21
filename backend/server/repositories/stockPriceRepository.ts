// server/repositories/stockPriceRepository.ts
import mysql from "mysql2/promise";

// AIが生成したニュースを一時的に保存しておくメモリ（キャッシュ）
const newsCache: Record<string, any> = {};

// DB接続設定（宇野さんの portfolio.get.ts と完全に一致させています）
const dbConfig = {
  host: process.env.MYSQL_HOST || "db",
  port: Number(process.env.MYSQL_PORT_INTERNAL || "3306"),
  user: process.env.MYSQL_USER || "ntr",
  password: process.env.MYSQL_PASSWORD || "ntrpass",
  database: process.env.MYSQL_DATABASE || "ntr",
};

export const stockPriceRepository = {
  // --- ニュースの保持（メモリ担当） ---
  async savePreGeneratedNews(scenarioId: string, month: number, newsData: any) {
    newsCache[`${scenarioId}-${month}`] = newsData;
  },
  async getCachedNews(scenarioId: string, month: number) {
    return newsCache[`${scenarioId}-${month}`] || null;
  },

  // --- 資産・株価の操作（DB担当：01_schema.sql の構造に準拠） ---
  async initializeUserAccount(scenarioId: string, balance: number, monthlySaving: number, month: number) {
    const conn = await mysql.createConnection(dbConfig);
    try {
      // scenario_trnテーブルに「初期投資額」とフロントから来た「月積立額」を保存
      await conn.execute(
        `INSERT INTO scenario_trn (scenario_id, user_id, years_start, initial_investment, monthly_savings_amount) VALUES (?, ?, ?, ?, ?)`,
        [scenarioId, 1, month.toString(), balance, monthlySaving]
      );
      return { balance };
    } finally { await conn.end(); }
  },

  async getUserStatus(scenarioId: string) {
    const conn = await mysql.createConnection(dbConfig);
    try {
      // ユーザーの最新の残高（初期投資額）を取得
      const [rows] = await conn.execute<any[]>(
        `SELECT initial_investment AS balance FROM scenario_trn WHERE scenario_id = ?`, [scenarioId]
      );
      return { balance: rows[0]?.balance || 0 };
    } finally { await conn.end(); }
  },

  async getLatestStockPrice(scenarioId: string) {
    const conn = await mysql.createConnection(dbConfig);
    try {
      // 最新の年月の株価データを全業界分取得
      const [rows] = await conn.execute<any[]>(
        `SELECT industry_id, stock_price FROM stock_price_monthly_mst WHERE years = (SELECT MAX(years) FROM stock_price_monthly_mst)`,
        []
      );
      return { prices: rows };
    } finally { await conn.end(); }
  }
};