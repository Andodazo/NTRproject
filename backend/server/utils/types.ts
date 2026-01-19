// API仕様書に基づくニュース記事の構造
export interface NewsArticle {
  id: string;
  category: string;
  labelJa: string;
  importance: number; // 1〜5
  headline: string;
  body: string;
  image?: {
    slot: number; // 1〜4
    contentType: string; // image/webp 等
    base64: string;
    alt: string;
  };
}

// ニュース全体のレスポンス
export interface NewsResponse {
  issue: string; // YYYY-MM
  articles: NewsArticle[];
  comment: string;
}

// ユーザーの資産状況（DB連携用）
export interface UserStatus {
  scenarioId: string;
  balance: number;   // 所持金
  assets: number;    // 総資産（評価額込み）
}

// APIレスポンス全体の型（フロントへ返す用）
export interface AdvanceApiResponse {
  id: string;
  level: string;
  message: string;
  data: {
    issue: string;
    balance: number;
    stock: any; // 宇野さん担当
    news: NewsResponse; // 五十嵐さん担当
    nextMonth: string;
  };
}