import { NewsResponse } from '../utils/types';

/** ニュース保持用のメモリキャッシュ（数値キー：202601等） */
const newsCache: Record<string, NewsResponse> = {};

export const stockPriceRepository = {
  
  // --- ニュース保持ロジック（バックエンドのメモリを使用） ---
  async savePreGeneratedNews(scenarioId: string, month: number, newsData: NewsResponse) {
    newsCache[`${scenarioId}-${month}`] = newsData;
  },

  async getCachedNews(scenarioId: string, month: number) {
    return newsCache[`${scenarioId}-${month}`] || null;
  },

  // --- 資産・株価ロジック（宇野さんのファイルが届き次第、実装を流し込む） ---

  /** 初回登録：積立額(monthlySaving)を受け取れるように拡張 */
  async initializeUserAccount(scenarioId: string, balance: number, monthlySaving: number, month: number) {
    console.log(`[DB] 初期登録: 資産${balance}円 / 月積立${monthlySaving}円`);
    // TODO: 宇野さんのDB挿入処理（INSERT INTO ...）
    return { balance };
  },

  async getUserStatus(scenarioId: string) {
    console.log(`[DB] 最新資産状況を取得中...`);
    // TODO: 宇野さんのDB取得処理（SELECT ...）
    return { balance: 1000000 }; 
  },

  async getLatestStockPrice(scenarioId: string) {
    console.log(`[DB] 最新株価を取得中...`);
    // TODO: 宇野さんのDB株価取得処理（SELECT ...）
    return { prices: [{ sector: "IT", price: 1500 }] }; 
  }
};