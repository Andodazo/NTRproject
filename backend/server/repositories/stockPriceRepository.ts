import { NewsResponse } from '../utils/types';

/**
 * ローカル環境用：データをメモリ上で保持するための変数（金庫）
 * サーバーを再起動するまでデータはここに居座り続けます
 */
const newsCache: Record<string, NewsResponse> = {}; // ニュース保持用
const userBalanceCache: Record<string, number> = {}; // 所持金保持用

export const stockPriceRepository = {
  
  // --- ニュースの保持と取得 ---

  /** 裏で作ったニュースをメモリに保持する */
  async savePreGeneratedNews(scenarioId: string, month: string, newsData: NewsResponse) {
    const key = `${scenarioId}-${month}`;
    newsCache[key] = newsData;
    console.log(`[Memory] ${month} のニュースをメモリに保管しました`);
  },

  /** 保持しているニュースがあれば取り出す */
  async getCachedNews(scenarioId: string, month: string): Promise<NewsResponse | null> {
    const key = `${scenarioId}-${month}`;
    return newsCache[key] || null;
  },

  // --- 資産・株価の処理 ---

  /** 初回：フロントから来た金額をメモリに保存 */
  async initializeUserAccount(scenarioId: string, initialBalance: number) {
    userBalanceCache[scenarioId] = initialBalance;
    console.log(`[Memory] 初期金額 ${initialBalance}円 を記録しました`);
    return { balance: initialBalance };
  },

  /** 現在の所持金をメモリから取得 */
  async getUserStatus(scenarioId: string) {
    return {
      balance: userBalanceCache[scenarioId] || 0
    };
  },

  /** DBから最新の株価を取得（現状はモック） */
  async getLatestStockPrice(scenarioId: string) {
    return { scenarioId, price: 1500 }; 
  }
};

//宇野が作ったものと置き換わる