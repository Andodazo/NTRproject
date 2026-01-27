import { readFileSync, existsSync } from "node:fs"
import { join, dirname } from "node:path"
import { fileURLToPath } from "node:url"

export type Category = "economy" | "politics" | "world" | "society" | "sports" | "culture"

const __dirname = dirname(fileURLToPath(import.meta.url))

// ✅ まずDocker(本番/開発)で確実にある場所を最優先
const DIR_CANDIDATES = [
  process.env.NEWS_PLACEHOLDER_DIR,
  "/app/server/assets/news_placeholders",
  // ローカル直実行用の保険
  join(__dirname, "..", "assets", "news_placeholders"),
].filter(Boolean) as string[]

function resolveDir(): string {
  for (const d of DIR_CANDIDATES) {
    if (existsSync(d)) return d
  }
  console.error("[newsPlaceholders] dir not found:", DIR_CANDIDATES)
  return ""
}

const NEWS_ASSET_DIR = resolveDir()

const FILE_BY_CATEGORY: Record<Category, string> = {
  economy: "economy.webp",
  politics: "politics.webp",
  world: "world.webp",
  society: "society.webp",
  sports: "sports.webp",
  culture: "culture.webp",
}
const DEFAULT_FILE = "default.webp"

const cache = new Map<string, string>()

function toBase64(fullPath: string): string {
  const hit = cache.get(fullPath)
  if (hit) return hit
  try {
    const b64 = readFileSync(fullPath).toString("base64")
    cache.set(fullPath, b64)
    return b64
  } catch (e) {
    console.error("[newsPlaceholders] read failed:", fullPath, e)
    return ""
  }
}

export function placeholderContentType(): "image/webp" {
  return "image/webp"
}

export function pickPlaceholderBase64(category: any): string {
  if (!NEWS_ASSET_DIR) return ""
  const c = String(category ?? "") as Category
  const file = (FILE_BY_CATEGORY as any)[c] ?? DEFAULT_FILE
  return toBase64(join(NEWS_ASSET_DIR, file))
}
