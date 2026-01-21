import { z } from "zod";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { createError, defineEventHandler, readBody } from "h3";

/**
 * ==========================================
 * 1. 型定義・定数（あなたの設計を完全継承）
 * ==========================================
 */
export type Category = "economy" | "politics" | "world" | "society" | "sports" | "culture";

export type NewsImage = {
  slot: 1 | 2 | 3 | 4;
  contentType: "image/webp";
  base64: string;
  alt: string;
};

export type Article = {
  id: string;
  category: Category;
  labelJa: string;
  importance: 1 | 2 | 3 | 4 | 5;
  headline: string;
  body: string;
  tagged: string; // XML形式で構造化された本文
  image?: NewsImage;
};

export type NewsResponse = {
  issue: {
    paperName: string;
    edition: string;
    publisher: string;
    publishDate: string;
    weekdayJa: string;
  };
  articles: Article[];
  comment: {
    text: string;
    relatedArticleIds: string[];
  };
};

export const newsBodySchema = z.object({
  date: z.string().min(1),
  articleCount: z.number().int().min(1).max(30).optional().default(8),
  sections: z.array(z.enum(["economy", "politics", "world", "society", "sports", "culture"])).optional(),
});

const PLACEHOLDER_WEBP_BASE64 = "UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AA/vuUAAA=";

/**
 * ==========================================
 * 2. メインロジック：generateNewsLogic
 * ==========================================
 */
export async function generateNewsLogic(
  dateInput: string | number,
  articleCount: number = 8,
  sections: Category[] = ["economy", "politics", "world", "society", "sports", "culture"],
  fakeFlag: boolean = false,
  currentPrices: any[] = [] // DBから渡された実際の市場データ
): Promise<NewsResponse> {
  const config = useRuntimeConfig();
  const apiKey = (config as any).geminiApiKey || process.env.GEMINI_API_KEY;

  // 日付の正規化 (YYYYMM -> YYYY-MM-DD)
  let publishDate = String(dateInput);
  if (publishDate.length === 6) {
    publishDate = `${publishDate.substring(0, 4)}-${publishDate.substring(4, 6)}-01`;
  }

  // APIキー不足時のフォールバック
  if (!apiKey) {
    console.warn("⚠️ APIキーがないため、モックデータを生成します。");
    return attachTop4Images(buildMockNews(publishDate, articleCount, sections, fakeFlag));
  }

  // DBの株価情報をAIに読み込ませるためのコンテキスト作成
  const priceContext = currentPrices.length > 0 
    ? "\n【重要：現在の市場データ】\n" + currentPrices.map(p => `- 業界ID ${p.industryId}: 株価 ${p.stockPrice}円`).join("\n")
    : "";

  const genAI = new GoogleGenerativeAI(apiKey);
  const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });

  const basePrompt = [
    "あなたはプロの経済記者です。",
    "指定された日付当時の社会情勢と、以下の市場データを踏まえた新聞記事を作成してください。",
    `【発行日】: ${publishDate}`,
    priceContext,
    `【記事数】: ${articleCount}件`,
    `【対象カテゴリ】: ${sections.join(", ")}`,
    "",
    "【出力形式：JSON】",
    "- articlesの各要素に id, category, labelJa, importance(1-5), headline, body を含めること。",
    "- commentは市場全体の総評とし、重要度上位4件のIDをrelatedArticleIdsに含めること。",
    fakeFlag ? "- 【命令】巧妙なフェイクニュースを1〜2件混ぜてください。" : "",
    "JSON以外のテキスト、説明、バッククォートなどは一切出力しないでください。"
  ].join("\n");

  try {
    const result = await model.generateContent(basePrompt);
    const text = result.response.text();
    const rawJson = safeParseJson(text);
    const normalized = normalizeGenerated(rawJson, publishDate);
    
    // 重要度上位に画像を割り当てて完成
    return attachTop4Images(normalized);

  } catch (error: any) {
    console.error("❌ AI News Logic Error:", error);
    throw createError({ statusCode: 500, statusMessage: "AI新聞の生成過程でエラーが発生しました。" });
  }
}

/**
 * ==========================================
 * 3. ヘルパー関数（データの洗浄・加工）
 * ==========================================
 */

function safeParseJson(raw: string): any {
  const trimmed = raw.trim();
  const jsonText = trimmed.replace(/^```json\s*|```$/g, "");
  try { return JSON.parse(jsonText); } catch (e) { throw new Error("AIの応答が正当なJSONではありません。"); }
}

function normalizeGenerated(g: any, publishDate: string): NewsResponse {
  const issue = {
    paperName: g?.issue?.paperName ?? "日本経済新聞 (仮想)",
    edition: g?.issue?.edition ?? "朝刊",
    publisher: g?.issue?.publisher ?? "AI News Service",
    publishDate,
    weekdayJa: weekdayJa(toJstDate(publishDate)),
  };

  const articles: Article[] = (Array.isArray(g?.articles) ? g.articles : []).map((a: any, i: number) => {
    const id = `a${String(i + 1).padStart(3, "0")}`;
    const category = (a?.category ?? "economy") as Category;
    const headline = String(a?.headline ?? "無題").trim();
    const body = String(a?.body ?? "本文なし").trim();

    return {
      id,
      category,
      labelJa: a?.labelJa ? String(a.labelJa) : getLabelJa(category),
      importance: (Number(a?.importance) >= 1 && Number(a?.importance) <= 5) ? (Number(a.importance) as Article["importance"]) : 3,
      headline,
      body,
      // XMLタグによる構造化
      tagged: `<headline>${escapeXml(headline)}</headline>\n<body>${escapeXml(body)}</body>`,
    };
  });

  const sortedArticles = [...articles].sort((x, y) => y.importance - x.importance || x.id.localeCompare(y.id));
  const top4Ids = sortedArticles.slice(0, 4).map((a: Article) => a.id);

  return {
    issue,
    articles,
    comment: {
      text: String(g?.comment?.text ?? "特記すべき市場の動きはありません。").trim(),
      relatedArticleIds: Array.isArray(g?.comment?.relatedArticleIds) ? g.comment.relatedArticleIds : top4Ids,
    },
  };
}

function attachTop4Images(news: NewsResponse): NewsResponse {
  const sorted = [...news.articles].sort((a, b) => b.importance - a.importance || a.id.localeCompare(b.id));
  const top4 = sorted.slice(0, 4);

  const withImages = news.articles.map((a: Article) => {
    const idx = top4.findIndex((t: Article) => t.id === a.id);
    if (idx === -1) return a;
    return {
      ...a,
      image: {
        slot: (idx + 1) as NewsImage["slot"],
        contentType: "image/webp" as const,
        base64: PLACEHOLDER_WEBP_BASE64,
        alt: `${a.labelJa}: ${a.headline}`,
      },
    };
  });
  return { ...news, articles: withImages };
}

function escapeXml(s: string): string {
  return s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&apos;");
}

function toJstDate(ymd: string): Date { return new Date(`${ymd}T00:00:00+09:00`); }
function weekdayJa(d: Date): string { return ["日曜", "月曜", "火曜", "水曜", "木曜", "金曜", "土曜"][d.getDay()]; }
function getLabelJa(cat: Category): string {
  const labels: Record<string, string> = { economy: "経済", politics: "政治", world: "国際", society: "社会", sports: "スポーツ", culture: "文化" };
  return labels[cat] || "経済";
}

function buildMockNews(publishDate: string, count: number, sections: Category[], fake: boolean): NewsResponse {
  return { 
    issue: { paperName: "経済新聞 (Mock)", edition: "朝刊", publisher: "SimPress", publishDate, weekdayJa: "月曜" }, 
    articles: [], 
    comment: { text: "AI接続エラーのため、モックデータを表示しています。", relatedArticleIds: [] } 
  };
}

export default defineEventHandler(async (event) => {
  const body = await readBody(event);
  const p = newsBodySchema.parse(body);
  return await generateNewsLogic(p.date, p.articleCount, p.sections as any, Math.random() < 0.4);
});