// server/repositories/stockPriceRepository.ts
import mysql from "mysql2/promise";

/**
 * ニュースキャッシュ（メモリ上の保存棚）
 * 通信を速くするために、一度作ったAIニュースはここに保管します
 */
const newsCache: Record<string, any> = {};

/**
 * MySQLへの接続設定
 * 宇野さんの作成した環境変数に合わせて .env から読み込みます
 */
const dbConfig = {
  host: process.env.MYSQL_HOST || "db",
  port: Number(process.env.MYSQL_PORT_INTERNAL || "3306"),
  user: process.env.MYSQL_USER || "ntr",
  password: process.env.MYSQL_PASSWORD || "ntrpass",
  database: process.env.MYSQL_DATABASE || "ntr",
};

export const stockPriceRepository = {
  // ニュースをキャッシュに保存
  async savePreGeneratedNews(scenarioId: string, month: number, newsData: any) {
    newsCache[`${scenarioId}-${month}`] = newsData;
  },
  
  // キャッシュからニュースを取得
  async getCachedNews(scenarioId: string, month: number) {
    return newsCache[`${scenarioId}-${month}`] || null;
  },

  /**
   * ユーザー口座の初期化
   * 01_schema.sql の scenario_trn テーブルに合わせて初期投資額と積立額をINSERTします
   */
  async initializeUserAccount(scenarioId: string, balance: number, monthlySaving: number, month: number) {
    const conn = await mysql.createConnection(dbConfig);
    try {
      await conn.execute(
        `INSERT INTO scenario_trn (scenario_id, user_id, years_start, initial_investment, monthly_savings_amount) VALUES (?, 1, ?, ?, ?)`,
        [scenarioId, month.toString(), balance, monthlySaving]
      );
      return { balance };
    } finally {
      await conn.end(); // 接続を閉じるのを忘れずに
    }
  },

  // 現在の資産残高を取得
  async getUserStatus(scenarioId: string) {
    const conn = await mysql.createConnection(dbConfig);
    try {
      const [rows] = await conn.execute<any[]>(
        `SELECT initial_investment AS balance FROM scenario_trn WHERE scenario_id = ?`, [scenarioId]
      );
      return { balance: rows[0]?.balance || 0 };
    } finally {
      await conn.end();
    }
  }
};