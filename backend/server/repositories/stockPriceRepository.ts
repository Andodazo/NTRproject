import { NewsResponse } from '../utils/types';

/**
 * ローカル環境用：ニュースデータだけを保持し続ける変数
 * サーバーが動いている間、AIが生成したニュースをここに溜めておきます
 */
const newsCache: Record<string, NewsResponse> = {};

export const stockPriceRepository = {
  
  // --- ニュース保持（バックエンドのメモリを使用） ---

  async savePreGeneratedNews(scenarioId: string, month: string, newsData: NewsResponse) {
    const key = `${scenarioId}-${month}`;
    newsCache[key] = newsData;
  },

  async getCachedNews(scenarioId: string, month: string) {
    const key = `${scenarioId}-${month}`;
    return newsCache[key] || null;
  },

  // --- 資産・株価（ここからはDB担当・宇野さんの領域） ---

  /** DBへ初期残高を登録 */
  async initializeUserAccount(scenarioId: string, balance: number, month: string) {
    console.log("[DB] initializeUserAccount 実行中...");
    // 実際にはここで DB(user_log_trn) に INSERT 
    return { balance };
  },

  /** DBから現在の資産額を取得 */
  async getUserStatus(scenarioId: string) {
    console.log("[DB] getUserStatus 取得中...");
    // 実際にはここで DB(simulation_result_trn) から SELECT
    return { balance: 1000000 }; 
  },

  /** DBから当月の株価を取得（記述書Step 5） */
  async getLatestStockPrice(scenarioId: string) {
    console.log("[DB] getLatestStockPrice 取得中...");
    // 実際にはここで DB(stock_price_monthly_mst) から SELECT
    return { prices: [{ sector: "IT", price: 1500 }] }; 
  }
};

//宇野が作ったものと置き換わる