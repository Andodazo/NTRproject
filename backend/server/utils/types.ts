// server/utils/types.ts

/**
 * AIから生成・中継されるニュースのデータ構造
 * API仕様書の「JSON返却形式」に準拠
 */
export interface NewsResponse {
  issue: string;      // 対象年月 (YYYY-MM)
  articles: Array<{
    id: string;
    category: string;
    labelJa: string;
    importance: number;
    headline: string;
    body: string;
    image?: {
      slot: number;
      contentType: string;
      base64: string;
      alt: string;
    };
  }>;
  comment: string;    // 日本株式市場の解説コメント
}

/**
 * DBから取得・中継される株価のデータ構造
 */
export interface StockResponse {
  scenarioId: string;
  prices: Array<{
    sector: string;   // 業界名
    price: number;    // 株価指数
  }>;
}

/**
 * フロントへ送る最終的な「箱詰め」データの型
 */
export interface AdvanceApiResponse {
  id: string;         // メッセージID (ER003など)
  data: {
    issue: string;
    balance: number;
    stock: StockResponse;
    news: NewsResponse;
    nextMonth: string; // 次回リクエスト用の予約年月
  };
}