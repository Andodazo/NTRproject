export interface NewsArticle {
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
}

export interface NewsResponse {
  issue: string;
  articles: NewsArticle[];
  comment: string;
}