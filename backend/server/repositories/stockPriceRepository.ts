import { NewsResponse } from '../utils/types';

/**
 * 数値型の年月をキーにしてニュースを保持するメモリキャッシュ
 */
const newsCache: Record<string, NewsResponse> = {};

export const stockPriceRepository = {
  
  // --- ニュース保持（メモリ） ---

  /** 引数 month を number 型で受け取るように変更 */
  async savePreGeneratedNews(scenarioId: string, month: number, newsData: NewsResponse) {
    const key = `${scenarioId}-${month}`;
    newsCache[key] = newsData;
    console.log(`[Memory] ${month} のニュースを保持しました`);
  },

  async getCachedNews(scenarioId: string, month: number) {
    const key = `${scenarioId}-${month}`;
    return newsCache[key] || null;
  },

  // --- 資産・株価（宇野さんのファイルが来たらここに実装を流し込む） ---

  async initializeUserAccount(scenarioId: string, balance: number, month: number) {
    console.log(`[DB準備] 初回登録: ${month}, ${balance}円`);
    // TODO: 宇野さんのDB処理と合体
    return { balance };
  },

  async getUserStatus(scenarioId: string) {
    console.log(`[DB準備] 最新残高を取得中...`);
    // TODO: 宇野さんのDB処理と合体
    return { balance: 1000000 }; 
  },

  async getLatestStockPrice(scenarioId: string) {
    console.log(`[DB準備] 株価データを取得中...`);
    // TODO: 宇野さんのDB処理と合体
    return { prices: [] }; 
  }
};