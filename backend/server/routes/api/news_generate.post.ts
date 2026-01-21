import { z } from "zod";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { createError, defineEventHandler, readBody } from "h3";

/**
 * ==========================================
 * 1. 型定義・定数セクション
 * ------------------------------------------
 * 新聞の構成要素（記事、画像配置、カテゴリ）を定義します。
 * ==========================================
 */
export type Category = "economy" | "politics" | "world" | "society" | "sports" | "culture";

export type NewsImage = {
  slot: 1 | 2 | 3 | 4;           // 画面上の配置場所 (1が一番大きい枠)
  contentType: "image/webp";
  base64: string;
  alt: string;
};

export type Article = {
  id: string;                    // 記事ID (a001...)
  category: Category;
  labelJa: string;               // 日本語ラベル (例: "経済")
  importance: 1 | 2 | 3 | 4 | 5; // AIが判定した重要度 (5が高)
  headline: string;              // 見出し
  body: string;                  // 本文
  tagged: string;                // 【こだわり】XMLタグで構造化された本文データ
  image?: NewsImage;             // 重要記事にのみ付与される画像データ
};

export type NewsResponse = {
  issue: {
    paperName: string;           // 新聞名
    edition: string;             // 版 (朝刊など)
    publisher: string;           // 発行元
    publishDate: string;         // 発行日 (YYYY-MM-DD)
    weekdayJa: string;           // 曜日
  };
  articles: Article[];           // 記事リスト
  comment: {
    text: string;                // 市場総評
    relatedArticleIds: string[]; // 注目記事ID
  };
};

// リクエストボディのバリデーション定義
export const newsBodySchema = z.object({
  date: z.string().min(1),
  articleCount: z.number().int().min(1).max(30).optional().default(8),
  sections: z.array(z.enum(["economy", "politics", "world", "society", "sports", "culture"])).optional(),
});

// 画像プレースホルダー (1px透明WebP)
const PLACEHOLDER_WEBP_BASE64 = "UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AA/vuUAAA=";

/**
 * ==========================================
 * 2. メインロジック：generateNewsLogic
 * ------------------------------------------
 * Gemini 2.5 Flash を使用して、市場データに基づいたニュースを生成します。
 * ==========================================
 */
export async function generateNewsLogic(
  dateInput: string | number,
  articleCount: number = 8,
  sections: Category[] = ["economy", "politics", "world", "society", "sports", "culture"],
  fakeFlag: boolean = false,
  currentPrices: any[] = [] // Advance APIから渡される「実際の市場価格」
): Promise<NewsResponse> {
  const config = useRuntimeConfig();
  const apiKey = (config as any).geminiApiKey || process.env.GEMINI_API_KEY;

  // 日付文字列の正規化 (例: 202601 -> 2026-01-01)
  let publishDate = String(dateInput);
  if (publishDate.length === 6) {
    publishDate = `${publishDate.substring(0, 4)}-${publishDate.substring(4, 6)}-01`;
  }

  // APIキーがない場合はモック（ダミーデータ）を返却
  if (!apiKey) {
    console.warn("⚠️ APIキー未設定: モックデータを返却します。");
    return attachTop4Images(buildMockNews(publishDate, articleCount, sections, fakeFlag));
  }

  // 【重要】市場データをAIへのプロンプトに埋め込む
  // これにより、グラフの動きとニュースの内容が一致します。
  const priceContext = currentPrices.length > 0 
    ? "\n【参照：現在の市場データ】\n" + currentPrices.map(p => `- 業界ID ${p.industryId}: 株価 ${p.stockPrice}円`).join("\n")
    : "";

  const genAI = new GoogleGenerativeAI(apiKey);
  
  // ★★★ ここで最新モデルを指定 ★★★
  const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });

  const basePrompt = [
    "あなたは冷徹かつ正確な経済記者です。",
    "指定された日付の情勢と、以下の市場データを踏まえた新聞記事を作成してください。",
    `【発行日】: ${publishDate}`,
    priceContext, // 株価データの注入
    `【記事数】: ${articleCount}件`,
    `【対象カテゴリ】: ${sections.join(", ")}`,
    "",
    "【出力JSON形式のルール】",
    "- articlesの各要素に id, category, labelJa, importance(1-5), headline, body を含めること。",
    "- tagged プロパティは不要です（後処理で生成します）。",
    "- commentは市場全体の総評とし、重要度上位4件のIDをrelatedArticleIdsに含めること。",
    fakeFlag ? "- 【極秘指令】読者を動揺させるようなフェイクニュースを1〜2件混ぜてください。" : "",
    "出力は純粋なJSONのみとしてください。Markdown記法や解説文は禁止です。"
  ].join("\n");

  try {
    // AI生成実行
    const result = await model.generateContent(basePrompt);
    const text = result.response.text();
    
    // JSONパースとデータ整形（ここでXMLタグ付けも行います）
    const rawJson = safeParseJson(text);
    const normalized = normalizeGenerated(rawJson, publishDate);
    
    // 重要度に応じて画像を割り当てて完了
    return attachTop4Images(normalized);

  } catch (error: any) {
    console.error("❌ Gemini 2.5 Flash Error:", error);
    throw createError({ statusCode: 500, statusMessage: "AI新聞生成エラーが発生しました。" });
  }
}

/**
 * ==========================================
 * 3. ヘルパー関数（データの洗浄・加工）
 * ==========================================
 */

/** AIの応答からJSON部分だけを安全に取り出す */
function safeParseJson(raw: string): any {
  const trimmed = raw.trim();
  // ```json ... ``` のようなMarkdownタグがあれば除去
  const jsonText = trimmed.replace(/^```json\s*|```$/g, "");
  try { return JSON.parse(jsonText); } catch (e) { throw new Error("AI応答のJSONパースに失敗しました。"); }
}

/** 生成データの正規化 & こだわりのXMLタグ付与 */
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
      // 重要度は1〜5の範囲に収める
      importance: (Number(a?.importance) >= 1 && Number(a?.importance) <= 5) ? (Number(a.importance) as Article["importance"]) : 3,
      headline,
      body,
      // 【ここがポイント】フロントエンドの表示用にXMLタグで包む
      tagged: `<headline>${escapeXml(headline)}</headline>\n<body>${escapeXml(body)}</body>`,
    };
  });

  // 重要度順（同じならID順）にソート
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

/** 重要度トップ4の記事に画像スロット(1〜4)を割り当てる */
function attachTop4Images(news: NewsResponse): NewsResponse {
  const sorted = [...news.articles].sort((a, b) => b.importance - a.importance || a.id.localeCompare(b.id));
  const top4 = sorted.slice(0, 4);

  const withImages = news.articles.map((a: Article) => {
    const idx = top4.findIndex((t: Article) => t.id === a.id);
    if (idx === -1) return a; // 上位4つ以外は画像なし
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

/** XML特殊文字のエスケープ処理 */
function escapeXml(s: string): string {
  return s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&apos;");
}

/** 日付ユーティリティ */
function toJstDate(ymd: string): Date { return new Date(`${ymd}T00:00:00+09:00`); }
function weekdayJa(d: Date): string { return ["日曜", "月曜", "火曜", "水曜", "木曜", "金曜", "土曜"][d.getDay()]; }
function getLabelJa(cat: Category): string {
  const labels: Record<string, string> = { economy: "経済", politics: "政治", world: "国際", society: "社会", sports: "スポーツ", culture: "文化" };
  return labels[cat] || "経済";
}

/** モックデータ生成（APIエラー時用） */
function buildMockNews(publishDate: string, count: number, sections: Category[], fake: boolean): NewsResponse {
  return { 
    issue: { paperName: "経済新聞 (Mock)", edition: "朝刊", publisher: "SimPress", publishDate, weekdayJa: "月曜" }, 
    articles: [], 
    comment: { text: "AI接続エラーのため、モックデータを表示しています。", relatedArticleIds: [] } 
  };
}

// Nuxt APIハンドラ定義
export default defineEventHandler(async (event) => {
  const body = await readBody(event);
  const p = newsBodySchema.parse(body);
  // フェイクニュースフラグを40%の確率でONにして実行
  return await generateNewsLogic(p.date, p.articleCount, p.sections as any, Math.random() < 0.4);
});