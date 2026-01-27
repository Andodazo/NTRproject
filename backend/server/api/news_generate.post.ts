import { z } from "zod"
import { GoogleGenerativeAI } from "@google/generative-ai"
import { createError, defineEventHandler, readBody } from "h3"
import { pickPlaceholderBase64, placeholderContentType } from "../utils/newsPlaceholders"


export type Category = "economy" | "politics" | "world" | "society" | "sports" | "culture"

export type NewsImage = {
  slot: 1 | 2 | 3 | 4
  contentType: "image/webp"
  base64: string
  alt: string
}

export type Article = {
  id: string
  category: Category
  labelJa: string
  importance: 1 | 2 | 3 | 4 | 5
  headline: string
  body: string
  tagged: string
  image?: NewsImage
}

export type NewsResponse = {
  issue: {
    paperName: string
    edition: string
    publisher: string
    publishDate: string
  }
  articles: Article[]
  comment: {
    text: string
    relatedArticleIds: string[]
  }
}

const bodySchema = z.object({
  date: z.string().min(1),
  articleCount: z.number().int().min(1).max(30).optional().default(8),
  sections: z.array(z.enum(["economy", "politics", "world", "society", "sports", "culture"])).optional(),
})

// 最終フォールバック（カテゴリ画像が未配置でも壊れないように）
const PLACEHOLDER_WEBP_BASE64 =
  "UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AA/vuUAAA="

// ✅ comment が空の時に必ず作る
function buildFallbackMarketComment(issueDateStr: string, articles: Article[]): string {
  const top = [...articles]
    .sort((a, b) => b.importance - a.importance || a.id.localeCompare(b.id))
    .slice(0, 3)

  const heads = top.map((a) => `・${a.labelJa}「${a.headline}」`).join("\n")

  // 200〜350字くらいを意識（厳密に数えてないけどこの長さは概ね入る）
  return [
    `${issueDateStr}の相場材料を整理します。`,
    `主な材料：\n${heads || "・主要材料は限定的"}`,
    `株価は為替や金利見通し、企業業績の変化に反応しやすい局面です。短期のノイズに振られず、分散とニュースの強弱を見て判断するのが無難でしょう。`,
  ].join("\n")
}

export async function generateNewsLogic(
  dateInput: string | number,
  articleCount: number = 8,
  sections: Category[] | undefined = undefined,
  fakeFlag: boolean = false,
  currentPrices: any[] = []
): Promise<NewsResponse> {
  const config = useRuntimeConfig()
  const apiKey = (config as any).geminiApiKey || process.env.GEMINI_API_KEY || ""

  const finalArticleCount = !articleCount || articleCount < 1 ? 8 : articleCount
  const defaultSections: Category[] = ["economy", "politics", "world", "society", "sports", "culture"]
  const finalSections = !sections || sections.length === 0 ? defaultSections : sections

  const issueDateStr = formatToIssueDate(dateInput)

  // ✅ モック禁止：キーが無いならエラー
  if (!apiKey) {
    throw createError({
      statusCode: 503,
      statusMessage: "GEMINI_API_KEY is not set (mock disabled)",
    })
  }

  const priceContext =
    currentPrices.length > 0
      ? "\n【参照：現在の市場データ】\n" +
        currentPrices.map((p) => `- 業界ID ${p.industryId}: 株価 ${p.stockPrice}円`).join("\n")
      : ""

  const genAI = new GoogleGenerativeAI(apiKey)
  const model = genAI.getGenerativeModel({
    model: "gemini-2.5-flash",
    generationConfig: {
      temperature: 0.9,
      topP: 0.95,
    },
  })

  const basePrompt = [
    "あなたは経済関連の新聞社です。",
    "ユーザからの入力の日付当時のニュースを、見出しと本文で新聞のように作成してください。",
    "ユーザからの入力は日付以外無視してください。",
    "実際の新聞のようにするために、経済関係を主体にしつつも、政治、国際、社会、スポーツ、文化など幅広く扱ってください。",
    "経済は日経平均株価、為替、金利、企業業績、経済指標などを含みます。",
    "各記事に importance（1〜5、数値が大きいほど重要）を付与してください。",
    "上位記事（importanceが高い記事）は、情景が想像できる具体的な描写を少し含めてください。",
    "出力は必ずJSON形式で、issue / articles / comment を含めて返してください。",
    "",
    fakeFlag
      ? "【fake_flag=true】過去のニュースで、事実に基づかないフェイクのような内容を少しいれてください。\n" +
        "経済関係のニュースにフェイクを入れるのを基調としますがどのジャンルにフェイクを入れるかは任せます。\n" +
        "フェイクニュースなのかは一見わからないようにしてください。\n" +
        "コメントにどのニュースがフェイクだったのかを示すようにしてください。"
      : "",
    "",
    "【制約条件】",
    `- publishDate は "${issueDateStr}"（この年月の月刊誌として振る舞ってください）`,
    priceContext,
    `- 記事数は ${finalArticleCount} 件`,
    `- category は次のいずれかのみ: ${finalSections.join(", ")}`,
    "- articles の各要素に id(a001形式), category, labelJa(日本語ラベル), importance(1-5), headline, body を含める",
    "- comment はニュース内容を踏まえた日本株式市場の簡潔な解説。",
    "- comment.text は必須。100～250字程度。株価/為替/金利/企業業績/指標のうち最低2つに触れる。",
    "- comment.relatedArticleIds は重要度上位4件のidを入れる",
    "",
    // ✅ 使い回しっぽさ対策
    `- すべての記事は必ず「${issueDateStr} 時点の出来事」として書き、見出し/本文にその月を示す具体情報（数値・制度・イベント名・固有名詞）を入れる`,
    "- 前月や他の月と同じ見出し・同じ展開の使い回しは禁止。毎回違うトピック/固有名詞を使う",
    "",
    // ✅ 「家電大手」「プロ野球固定」を避ける
    "【多様性ルール】",
    "- スポーツ記事はプロ野球固定を禁止。サッカー/バスケ/格闘技/テニス/五輪競技などを混ぜる",
    "- 企業ニュースは家電固定を禁止。自動車/金融/商社/IT/小売/素材/建設/医薬などに分散する",
    "- 見出しの言い回しを毎回変える（テンプレ連発禁止）",
    "",
    "JSON以外（説明文、コードフェンス、注釈）は一切出力しないでください。",
  ]
    .filter(Boolean)
    .join("\n")

  try {
    const result = await model.generateContent(basePrompt)
    const text = result.response.text()

    const generated = safeParseJson(text)
    const normalized = normalizeGenerated(generated, issueDateStr)

    // ✅ 画像生成はしない：カテゴリ別ダミーを差し込む
    return attachTop4PlaceholderImages(normalized)
  } catch (error: any) {
    const status = Number(error?.status ?? error?.response?.status ?? 0)
    const msg = String(error?.message ?? "AI generation failed")

    console.error("❌ news_generate: Gemini Error:", error)

    throw createError({
      statusCode: status || 500,
      statusMessage: status === 429 ? "Gemini rate limit (429)" : "AI generation failed",
      message: msg,
    })
  }
}

export default defineEventHandler(async (event): Promise<NewsResponse> => {
  const body = bodySchema.parse(await readBody(event))
  return await generateNewsLogic(body.date, body.articleCount, body.sections, Math.random() < 0.4)
})

function formatToIssueDate(input: string | number): string {
  const s = String(input).trim()
  if (/^\d{6}$/.test(s)) {
    const y = s.substring(0, 4)
    const m = s.substring(4, 6)
    return `${y}年${Number(m)}月号`
  }
  if (/^\d{4}-\d{2}$/.test(s)) {
    const [y, m] = s.split("-")
    return `${y}年${Number(m)}月号`
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const [y, m] = s.split("-")
    return `${y}年${Number(m)}月号`
  }
  return s
}

function labelJa(category: Category): string {
  const map: Record<string, string> = {
    economy: "経済",
    politics: "政治",
    world: "国際",
    society: "社会",
    sports: "スポーツ",
    culture: "文化",
  }
  return map[category] || "経済"
}

function safeParseJson(raw: string): any {
  const trimmed = raw.trim()
  const fence = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i)
  const jsonText = fence ? fence[1].trim() : trimmed
  return JSON.parse(jsonText)
}

function normalizeGenerated(g: any, issueDateStr: string): NewsResponse {
  const issue = {
    paperName: g?.issue?.paperName ?? "NTR経済新聞",
    edition: g?.issue?.edition ?? "月刊",
    publisher: g?.issue?.publisher ?? "NTR経済新聞社",
    publishDate: issueDateStr,
  }

  const articlesRaw: any[] = Array.isArray(g?.articles) ? g.articles : []
  const articles: Article[] = articlesRaw.map((a, i) => {
    const id = `a${String(i + 1).padStart(3, "0")}`
    const category: Category = (a?.category ?? "economy") as Category
    const importance = clampImportance(a?.importance)
    const headline = String(a?.headline ?? "").trim() || "（見出し未生成）"
    const body = String(a?.body ?? "").trim() || "（本文未生成）"
    return {
      id,
      category,
      labelJa: a?.labelJa ? String(a.labelJa) : labelJa(category),
      importance,
      headline,
      body,
      tagged: `<headline>${escapeXml(headline)}</headline>\n<body>${escapeXml(body)}</body>`,
    }
  })

  const top4Ids = [...articles]
    .sort((x, y) => y.importance - x.importance || x.id.localeCompare(y.id))
    .slice(0, 4)
    .map((a) => a.id)

  // ✅ comment.text が空なら必ず作る（未生成を出さない）
  const rawText = String(g?.comment?.text ?? "").trim()
  const commentText = rawText || buildFallbackMarketComment(issueDateStr, articles)

  // relatedArticleIds が空配列の時も top4 に倒す
  const rel =
    Array.isArray(g?.comment?.relatedArticleIds) && g.comment.relatedArticleIds.length > 0
      ? g.comment.relatedArticleIds
      : top4Ids

  const comment = {
    text: commentText,
    relatedArticleIds: rel,
  }

  return { issue, articles, comment }
}

function clampImportance(v: any): 1 | 2 | 3 | 4 | 5 {
  const n = Number(v)
  if (n >= 5) return 5
  if (n <= 1) return 1
  if (n === 2 || n === 3 || n === 4) return n
  return 3
}

function escapeXml(s: string): string {
  return s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;")
}

/**
 * ✅ 画像は生成しない
 * 重要度上位4件に slot を振り、カテゴリ別ダミー画像を差し込む
 */
function attachTop4PlaceholderImages(news: NewsResponse): NewsResponse {
  const sorted = [...news.articles].sort(
    (a, b) => (b.importance ?? 0) - (a.importance ?? 0) || a.id.localeCompare(b.id)
  )
  const top4 = sorted.slice(0, 4)

  const withImages = news.articles.map((a) => {
    const idx = top4.findIndex((t) => t.id === a.id)
    if (idx === -1) return a

    // カテゴリ別の base64（無ければ最終フォールバック）
    const b64 = pickPlaceholderBase64(a.category) || PLACEHOLDER_WEBP_BASE64

    return {
      ...a,
      image: {
        slot: (idx + 1) as 1 | 2 | 3 | 4,
        contentType: placeholderContentType(),
        base64: b64,
        alt: `${a.labelJa ?? "記事"}のイメージ`,
      },
    }
  })

  return { ...news, articles: withImages }
}
