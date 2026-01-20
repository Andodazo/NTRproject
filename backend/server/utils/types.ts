/**
 * ニュースの型定義（API仕様書準拠）
 */
export interface NewsResponse {
  issue: string;
  articles: Array<{
    id: string;
    category: string;
    labelJa: string;
    importance: number;
    headline: string;
    body: string;
    image?: { slot: number; base64: string; contentType: string; alt: string; };
  }>;
  comment: string;
}

/**
 * フロントへ返す最終レスポンスの型
 */
export interface AdvanceApiResponse {
  id: string;
  data: {
    issue: string;
    balance: number;
    stock: any;
    news: NewsResponse;
    nextMonth: string;
  };
}