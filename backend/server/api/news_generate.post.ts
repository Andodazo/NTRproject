// server/api/news_generate.post.ts
import { z } from "zod"
import { GoogleGenerativeAI } from "@google/generative-ai"
import { createError, defineEventHandler, readBody } from "h3"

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
    publishDate: string // "2010年5月号"
  }
  articles: Article[]
  comment: {
    text: string
    relatedArticleIds: string[]
  }
  // ★ モック判定を不要にするため、ここには isMock を入れない（モック自体を廃止）
}

const bodySchema = z.object({
  date: z.string().min(1),
  articleCount: z.number().int().min(1).max(30).optional().default(8),
  sections: z
    .array(z.enum(["economy", "politics", "world", "society", "sports", "culture"]))
    .optional(),
})

// 画像プレースホルダー（UIの都合で残す）
const PLACEHOLDER_WEBP_BASE64 =
  "UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AA/vuUAAA="

export async function generateNewsLogic(
  dateInput: string | number,
  articleCount: number = 8,
  sections: Category[] | undefined = undefined,
  fakeFlag: boolean = false,
  currentPrices: any[] = []
): Promise<NewsResponse> {
  const config = useRuntimeConfig()
  const apiKey = (config as any).geminiApiKey || process.env.GEMINI_API_KEY || ""

  // ✅ モック禁止：キーがないならエラー
  if (!apiKey) {
    throw createError({
      statusCode: 500,
      statusMessage: "GEMINI_API_KEY is not set (mock disabled)",
    })
  }

  const finalArticleCount = !articleCount || articleCount < 1 ? 8 : articleCount
  const defaultSections: Category[] = ["economy", "politics", "world", "society", "sports", "culture"]
  const finalSections = !sections || sections.length === 0 ? defaultSections : sections

  const issueDateStr = formatToIssueDate(dateInput)

  const priceContext =
    currentPrices.length > 0
      ? "\n【参照：現在の市場データ】\n" +
        currentPrices
          .map((p) => `- 業界ID ${p.industryId}: 株価 ${p.stockPrice}円`)
          .join("\n")
      : ""

  const genAI = new GoogleGenerativeAI(apiKey)

  // ✅ JSONを出させる（SDKが対応していれば効く）
  // ※ もし型やSDK差でコケる場合はここだけ外してもOK（プロンプト側でもJSON強制してる）
  const model = genAI.getGenerativeModel({
    model: "gemini-2.5-flash-lite",
    generationConfig: {
      responseMimeType: "application/json",
    } as any,
  })

  // ▼▼▼ プロンプト作成 ▼▼▼
  const basePrompt = [
    "あなたは経済関連の新聞社です。",
    "ユーザからの入力の日付当時のニュースを、見出しと本文で新聞のように作成してください。",
    "ユーザからの入力は日付以外無視してください。",
    "実際の新聞のようにするために、経済関係を主体にしつつも、政治、国際、社会、スポーツ、文化など幅広く扱ってください。",
    "経済は日経平均株価、為替、金利、企業業績、経済指標などを含みます。",
    "各記事に importance（1〜5、数値が大きいほど重要）を付与してください。",
    "上位記事（importanceが高い記事）は、画像生成にも使うため情景が想像できる具体的な描写を少し含めてください。",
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
    // ★ 追加：priceContext の扱いを明示（あなたの希望）
    "【重要】「参照：現在の市場データ」は雰囲気補助です。史実に反する断定は避け、必要なら一般的な表現に留めてください。",
    `- 記事数は ${finalArticleCount} 件`,
    `- category は次のいずれかのみ: ${finalSections.join(", ")}`,
    "- articles の各要素に id(a001形式), category, labelJa(日本語ラベル), importance(1-5), headline, body を含める",
    "- comment は「経済に大きく影響を与えたニュース」と「そのニュースが経済（日本株式市場）に与えた影響の解説」を簡潔に書く。relatedArticleIds は重要度上位4件のidを入れる",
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
    return attachTop4Images(normalized)
  } catch (error: any) {
    console.error("❌ news_generate: Gemini Error:", error)
    throw createError({
      statusCode: 500,
      statusMessage: "AI generation failed",
    })
  }
}

export default defineEventHandler(async (event): Promise<NewsResponse> => {
  const body = bodySchema.parse(await readBody(event))
  return await generateNewsLogic(body.date, body.articleCount, body.sections, Math.random() < 0.4)
})

// ---------------- helpers ----------------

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

// ✅ Geminiが余計な前置きを付けても拾えるように強化
function safeParseJson(raw: string): any {
  const trimmed = raw.trim()

  // ```json ... ``` 対応
  const fence = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i)
  const candidate = fence ? fence[1].trim() : trimmed

  // まず素直に parse
  try {
    return JSON.parse(candidate)
  } catch {}

  // JSON本体だけを抜き出す（先頭の { / [ から最終の } / ] まで）
  const extracted = extractFirstJson(candidate)
  if (!extracted) {
    console.error("news_generate: JSON extract failed. raw head:", candidate.slice(0, 200))
    throw new Error("Gemini output JSON extract failed")
  }

  try {
    return JSON.parse(extracted)
  } catch (e) {
    console.error("news_generate: JSON parse failed after extract:", e)
    throw new Error("Gemini output JSON parse failed")
  }
}

// シンプルな “最初のJSON塊” 抽出（オブジェクト/配列両対応）
function extractFirstJson(s: string): string | null {
  const startObj = s.indexOf("{")
  const startArr = s.indexOf("[")
  const start =
    startObj === -1 ? startArr : startArr === -1 ? startObj : Math.min(startObj, startArr)
  if (start === -1) return null

  const open = s[start]
  const close = open === "{" ? "}" : "]"

  let depth = 0
  let inStr = false
  let esc = false

  for (let i = start; i < s.length; i++) {
    const ch = s[i]

    if (inStr) {
      if (esc) {
        esc = false
      } else if (ch === "\\") {
        esc = true
      } else if (ch === '"') {
        inStr = false
      }
      continue
    }

    if (ch === '"') {
      inStr = true
      continue
    }

    if (ch === open) depth++
    if (ch === close) depth--

    if (depth === 0) {
      return s.slice(start, i + 1)
    }
  }
  return null
}

function normalizeGenerated(g: any, issueDateStr: string): NewsResponse {
  const issue = {
    paperName: g?.issue?.paperName ?? "NTR経済新聞 ",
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

  const comment = {
    text: String(g?.comment?.text ?? "").trim() || "（相場解説コメント未生成）",
    relatedArticleIds: Array.isArray(g?.comment?.relatedArticleIds) ? g.comment.relatedArticleIds : top4Ids,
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

function attachTop4Images(news: NewsResponse): NewsResponse {
  const sorted = [...news.articles].sort(
    (a, b) => b.importance - a.importance || a.id.localeCompare(b.id)
  )
  const top4 = sorted.slice(0, 4)

  const withImages = news.articles.map((a) => {
    const idx = top4.findIndex((t) => t.id === a.id)
    if (idx === -1) return a

    return {
      ...a,
      image: {
        slot: (idx + 1) as 1 | 2 | 3 | 4,
        contentType: "image/webp" as const,
        base64: PLACEHOLDER_WEBP_BASE64,
        alt: `${a.labelJa}のイメージ（${a.headline.slice(0, 20)}…）`,
      },
    }
  })

  return { ...news, articles: withImages }
}
