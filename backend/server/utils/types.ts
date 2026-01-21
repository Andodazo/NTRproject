/**
 * ニュース記事の1件ずつの型（API仕様書準拠）
 */
export interface NewsArticle {
  id: string;
  category: string;
  labelJa: string;
  importance: number;
  headline: string;
  body: string;
  image?: { slot: number; base64: string; contentType: string; alt: string; };
}

/**
 * 新聞全体の型
 */
export interface NewsResponse {
  issue: string;
  articles: NewsArticle[];
  comment: string;
}

/**
 * フロントへ送る最終的な「箱」の型
 */
export interface AdvanceApiResponse {
  id: string;
  data: {
    issue: string;
    balance: number;   // DBから取得
    stock: any;        // DBから取得
    news: NewsResponse; // メモリから取得
    nextMonth: string;
  };
}