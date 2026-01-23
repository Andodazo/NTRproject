// src/components/NewspaperUI.tsx
import React, { useMemo } from "react"

// --------------------
// Types
// --------------------
export type NewsIssue = {
  paperName: string
  edition?: string
  publisher?: string
  publishDate: string // YYYY-MM-DD
  weekdayJa?: string
}

export type NewsArticle = {
  id: string
  category?: string
  labelJa?: string
  importance?: number
  headline: string
  body: string
  tagged?: string
  image?: {
    slot?: number // 1..4
    contentType?: string
    base64?: string
    alt?: string
  }
}

type Props = {
  issue?: NewsIssue
  articles?: NewsArticle[]
  className?: string

  viewportWidth?: number | string
  viewportHeight?: number | string

  pageWidth?: number
  pageHeight?: number
  pageGap?: number
}

// --------------------
// Tunables
// --------------------
const DEFAULT_PAGE_W = 820
const DEFAULT_PAGE_H = 1120
const DEFAULT_PAGE_GAP = 18

const OUTER_PAD = 4

const BORDER_OUT = 2
const BORDER_IN = 3

const BG = "#cfcfcf"
const PAPER_BG = "#fff"

const HEAD_H = 74
const HEAD_FONT = 34
const BODY_FONT = 16

// 右上の「新聞名/日付」列
const MAST_COL_W = 110
const MAST_NAME_H = 420
const MAST_DATE_H = 130

// 新聞名の左に置く「見出し1（縦）」列
const H1_COL_W = 70

// 写真枠
const PHOTO_TOP_W = 1 // （互換用：未使用）
const PHOTO_BOX = { w: 300, h: 190 }

// ★本文を強制改行する幅（縦書きの“列”が増えすぎない程度）
const FORCE_BREAK_EVERY = 18

// --------------------
// Helpers
// --------------------
function safeText(v?: string) {
  return (v ?? "").trim()
}

function fmtDate(issue?: NewsIssue) {
  const d = safeText(issue?.publishDate)
  const w = safeText(issue?.weekdayJa)
  return w ? `${d} ${w}` : d
}

function normalizeArticles(input: NewsArticle[] | undefined, need: number): NewsArticle[] {
  const arr = (input ?? []).slice()
  arr.sort((a, b) => (b.importance ?? 0) - (a.importance ?? 0))

  const out: NewsArticle[] = []
  for (let i = 0; i < need; i++) {
    const a = arr[i]
    if (a) out.push(a)
    else {
      out.push({
        id: `dummy-${i + 1}`,
        headline: `記事${i + 1} 見出し`,
        body: "（本文省略）",
        importance: 0,
      })
    }
  }
  return out
}

function pickImageBySlot(all: NewsArticle[], slotNo: 1 | 2 | 3 | 4) {
  return all.find((a) => a.image?.slot === slotNo)?.image
}

function toDataUrl(img?: { contentType?: string; base64?: string }) {
  if (!img?.base64) return ""
  return `data:${img.contentType ?? "image/webp"};base64,${img.base64}`
}

/**
 * ✅ 全記事で必ず改行させる
 * - 既存の改行は維持
 * - 1行が長すぎる場合、強制的に \n を挿入
 */
function forceBreakAll(text: string, every = FORCE_BREAK_EVERY) {
  const s = safeText(text)
  if (!s) return ""
  return s
    .split("\n")
    .map((line) => {
      if (!line) return ""
      const chunks = line.match(new RegExp(`.{1,${every}}`, "g"))
      return chunks ? chunks.join("\n") : line
    })
    .join("\n")
}

// --------------------
// Small UI parts
// --------------------
function Frame({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
  return (
    <div
      style={{
        background: BG,
        border: `${BORDER_OUT}px solid #000`,
        padding: 10,
        boxSizing: "border-box",
        ...style,
      }}
    >
      <div
        style={{
          width: "100%",
          height: "100%",
          background: BG,
          border: `${BORDER_IN}px solid #000`,
          boxSizing: "border-box",
          padding: 10,
        }}
      >
        <div
          style={{
            width: "100%",
            height: "100%",
            background: BG,
            border: `${BORDER_OUT}px solid #000`,
            boxSizing: "border-box",
            padding: 10,
          }}
        >
          <div style={{ width: "100%", height: "100%", position: "relative" }}>{children}</div>
        </div>
      </div>
    </div>
  )
}

function HeaderBar({ text }: { text: string }) {
  return (
    <div
      style={{
        height: HEAD_H,
        background: BG,
        borderBottom: `${BORDER_OUT}px solid #000`,
        display: "flex",
        alignItems: "center",
        padding: "0 14px",
        boxSizing: "border-box",
        fontSize: HEAD_FONT,
        fontWeight: 900,
        color: "#000",
        overflow: "hidden",
        whiteSpace: "nowrap",
        textOverflow: "ellipsis",
      }}
    >
      {text}
    </div>
  )
}

/**
 * ✅ 文字が隠れない＆必ず改行（確実版）
 * - forceBreakAll() で \n を入れる
 * - さらに \n を <br/> に変換して「必ず改行」として扱う
 *   （縦書き + overflow 周りで \n が効かないケースの保険）
 */
function VBody({ text }: { text: string }) {
  const t = forceBreakAll(text)
  const lines = t.split("\n")

  return (
    <div
      style={{
        writingMode: "vertical-rl",
        textOrientation: "mixed",
        fontSize: BODY_FONT,
        lineHeight: 1.45,
        color: "#000",

        height: "100%",
        width: "100%",
        maxHeight: "100%",
        maxWidth: "100%",
        overflow: "hidden",
        boxSizing: "border-box",

        // ★端切れ防止（記事5/4で効く）
        paddingInline: 6,
        paddingBlock: 2,

        // ★保険：長い連続文字でも割る
        overflowWrap: "anywhere",
        wordBreak: "break-all",
        whiteSpace: "normal",
      }}
    >
      {lines.map((line, i) => (
        <React.Fragment key={i}>
          {line}
          {i !== lines.length - 1 && <br />}
        </React.Fragment>
      ))}
    </div>
  )
}

function PhotoBox({
  img,
  label = "写真",
  style,
}: {
  img?: { contentType?: string; base64?: string; alt?: string }
  label?: string
  style?: React.CSSProperties
}) {
  const src = toDataUrl(img)
  return (
    <div
      style={{
        background: BG,
        border: `${BORDER_OUT}px solid #000`,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
        color: "#000",
        ...style,
      }}
    >
      {src ? (
        <img
          src={src}
          alt={img?.alt ?? "photo"}
          style={{ width: "100%", height: "100%", objectFit: "cover" }}
        />
      ) : (
        <span style={{ fontSize: 16 }}>{label}</span>
      )}
    </div>
  )
}

function ArticleCard({
  header,
  children,
  noHeader,
}: {
  header: string
  children: React.ReactNode
  noHeader?: boolean
}) {
  return (
    <div
      style={{
        background: PAPER_BG,
        border: `${BORDER_OUT}px solid #000`,
        overflow: "hidden",
        display: "grid",
        gridTemplateRows: noHeader ? "1fr" : `${HEAD_H}px 1fr`,
        minHeight: 0,
      }}
    >
      {noHeader ? null : <HeaderBar text={header} />}
      <div style={{ minHeight: 0, height: "100%", overflow: "hidden" }}>{children}</div>
    </div>
  )
}

// --------------------
// Main
// --------------------
export function NewspaperUI({
  issue,
  articles,
  className,
  viewportWidth = "100%",
  viewportHeight,
  pageWidth = DEFAULT_PAGE_W,
  pageHeight = DEFAULT_PAGE_H,
  pageGap = DEFAULT_PAGE_GAP,
}: Props) {
  const a = useMemo(() => normalizeArticles(articles, 8), [articles])

  const A1 = a[0]
  const A2 = a[1]
  const A3 = a[2]
  const A4 = a[3]
  const A5 = a[4]
  const A6 = a[5]
  const A7 = a[6]
  const A8 = a[7]

  const IMG1 = pickImageBySlot(a, 1)
  const IMG2 = pickImageBySlot(a, 2)
  const IMG3 = pickImageBySlot(a, 3)
  const IMG4 = pickImageBySlot(a, 4)

  const paperName = safeText(issue?.paperName) || "日本経済新聞（架空）"
  const dateText = fmtDate(issue) || "2023-06-01 木曜"

  const innerW = pageWidth * 2 + pageGap + OUTER_PAD * 2
  const innerH = pageHeight + OUTER_PAD * 2

  return (
    <div className={className ?? ""}>
      <div
        style={{
          width: viewportWidth,
          height: viewportHeight ?? pageHeight + OUTER_PAD * 2,
          overflow: "auto",
          background: "#fff",
          border: "1px solid #000",
        }}
      >
        <div
          style={{
            position: "relative",
            width: innerW,
            minWidth: innerW,
            height: innerH,
          }}
        >
          <div
            style={{
              position: "absolute",
              left: OUTER_PAD,
              top: OUTER_PAD,
              width: pageWidth * 2 + pageGap,
              height: pageHeight,
              display: "flex",
              gap: pageGap,
            }}
          >
            {/* =========================
                LEFT PAGE (記事6/5/8/7)
               ========================= */}
            <Frame style={{ width: pageWidth, height: pageHeight }}>
              <div
                style={{
                  width: "100%",
                  height: "100%",
                  display: "grid",
                  gridTemplateColumns: "0.9fr 1.1fr",
                  gridTemplateRows: "0.46fr 0.54fr",
                  gap: 12,
                  minHeight: 0,
                }}
              >
                {/* 記事6（普通の見出し＋本文） */}
                <ArticleCard header={safeText(A6.headline) || "記事6 見出し"}>
                  <div
                    style={{
                      padding: 14,
                      height: "100%",
                      boxSizing: "border-box",
                      minHeight: 0,
                      overflow: "hidden",
                    }}
                  >
                    <VBody text={safeText(A6.body) || "（本文省略）"} />
                  </div>
                </ArticleCard>

                {/* 記事5（写真＋本文） */}
                <ArticleCard header={safeText(A5.headline) || "記事5 見出し"}>
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: `minmax(260px, ${PHOTO_BOX.w}px) 1fr`,
                      gap: 8,
                      padding: 10,
                      boxSizing: "border-box",
                      height: "100%",
                      minHeight: 0,
                      overflow: "hidden",
                      alignItems: "start",
                    }}
                  >
                    <PhotoBox
                      img={IMG4}
                      style={{
                        width: PHOTO_BOX.w,
                        height: PHOTO_BOX.h,
                        justifySelf: "start",
                        alignSelf: "start",
                      }}
                    />
                    <div style={{ minHeight: 0, height: "100%", overflow: "hidden" }}>
                      <VBody text={safeText(A5.body) || "（本文省略）"} />
                    </div>
                  </div>
                </ArticleCard>

                {/* 記事8 */}
                <ArticleCard header={safeText(A8.headline) || "記事8 見出し"}>
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: `${PHOTO_BOX.w}px 1fr`,
                      gridTemplateRows: `${PHOTO_BOX.h}px 1fr`,
                      gap: 12,
                      padding: 12,
                      height: "100%",
                      boxSizing: "border-box",
                      minHeight: 0,
                      overflow: "hidden",
                      alignItems: "start",
                    }}
                  >
                    <PhotoBox
                      img={IMG3}
                      style={{
                        width: PHOTO_BOX.w,
                        height: PHOTO_BOX.h,
                        justifySelf: "start",
                        alignSelf: "start",
                      }}
                    />
                    <div />
                    <div
                      style={{
                        gridColumn: "1 / span 2",
                        minHeight: 0,
                        height: "100%",
                        overflow: "hidden",
                      }}
                    >
                      <VBody text={safeText(A8.body) || "（本文省略）"} />
                    </div>
                  </div>
                </ArticleCard>

                {/* 記事7 */}
                <ArticleCard header={safeText(A7.headline) || "記事7 見出し"}>
                  <div
                    style={{
                      padding: 14,
                      height: "100%",
                      boxSizing: "border-box",
                      minHeight: 0,
                      overflow: "hidden",
                    }}
                  >
                    <VBody text={safeText(A7.body) || "（本文省略）"} />
                  </div>
                </ArticleCard>

                <div
                  style={{
                    position: "absolute",
                    left: 14,
                    bottom: 8,
                    fontSize: 12,
                    color: "#000",
                    background: BG,
                    padding: "2px 6px",
                    border: "1px solid #000",
                  }}
                >
                  {paperName} / {dateText}
                </div>
              </div>
            </Frame>

            {/* =========================
                RIGHT PAGE
               ========================= */}
            <Frame style={{ width: pageWidth, height: pageHeight }}>
              <div
                style={{
                  width: "100%",
                  height: "100%",
                  display: "grid",
                  gridTemplateRows: "0.52fr 0.48fr",
                  gap: 12,
                  minHeight: 0,
                }}
              >
                {/* 上段：記事2 / (写真+記事1本文) / 見出し1(縦) / 新聞名 */}
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: `1fr 1.05fr ${H1_COL_W}px ${MAST_COL_W}px`,
                    gap: 6, // ★余白感を減らす
                    minHeight: 0,
                  }}
                >
                  {/* 記事2 */}
                  <ArticleCard header={safeText(A2.headline) || "記事2 見出し"}>
                    <div
                      style={{
                        padding: 14,
                        height: "100%",
                        boxSizing: "border-box",
                        minHeight: 0,
                        overflow: "hidden",
                      }}
                    >
                      <VBody text={safeText(A2.body) || "（本文省略）"} />
                    </div>
                  </ArticleCard>

                  {/* 写真 + 記事1本文（隙間 0 / 二重線なし / “下に貫通”防止） */}
                  <div
                    style={{
                      display: "grid",
                      gridTemplateRows: "0.36fr 0.64fr",
                      gap: 0, // ★ここが「隙間」の主因
                      minHeight: 0,
                      overflow: "hidden",
                    }}
                  >
                    <PhotoBox
                      img={IMG1}
                      style={{
                        width: "100%",
                        height: "100%",
                        minHeight: 0,
                        borderBottom: `${BORDER_OUT}px solid #000`,
                      }}
                    />

                    <div
                      style={{
                        background: PAPER_BG,
                        border: `${BORDER_OUT}px solid #000`,
                        borderTop: "0px", // 二重線防止
                        padding: 14,
                        boxSizing: "border-box",
                        minHeight: 0,
                        height: "100%",
                        overflow: "hidden",
                      }}
                    >
                      <VBody text={safeText(A1.body) || "（本文省略）"} />
                    </div>
                  </div>

                  {/* 見出し1（縦） */}
                  <div
                    style={{
                      background: BG,
                      border: `${BORDER_OUT}px solid #000`,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      padding: 6,
                      boxSizing: "border-box",
                      minHeight: 0,
                      overflow: "hidden",
                    }}
                  >
                    <div
                      style={{
                        writingMode: "vertical-rl",
                        textOrientation: "mixed",
                        fontSize: 34,
                        fontWeight: 900,
                        color: "#000",
                        lineHeight: 1.1,
                      }}
                    >
                      {safeText(A1.headline) || "記事1 見出し"}
                    </div>
                  </div>

                  {/* 新聞名/日付 */}
                  <div
                    style={{
                      background: BG,
                      border: `${BORDER_OUT}px solid #000`,
                      display: "grid",
                      gridTemplateRows: `${MAST_NAME_H}px ${MAST_DATE_H}px 1fr`,
                      overflow: "hidden",
                      minHeight: 0,
                    }}
                  >
                    <div
                      style={{
                        borderBottom: `${BORDER_OUT}px solid #000`,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        padding: 6,
                        overflow: "hidden",
                      }}
                    >
                      <div
                        style={{
                          writingMode: "vertical-rl",
                          textOrientation: "mixed",
                          fontSize: 44,
                          fontWeight: 900,
                          color: "#000",
                          lineHeight: 1.05,
                        }}
                      >
                        {paperName}
                      </div>
                    </div>

                    <div
                      style={{
                        borderBottom: `${BORDER_OUT}px solid #000`,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        padding: 6,
                        overflow: "hidden",
                      }}
                    >
                      <div
                        style={{
                          writingMode: "vertical-rl",
                          textOrientation: "mixed",
                          fontSize: 18,
                          fontWeight: 800,
                          color: "#000",
                        }}
                      >
                        {dateText}
                      </div>
                    </div>

                    <div />
                  </div>
                </div>

                {/* 下段：記事4 / 記事3 */}
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1.05fr 0.95fr",
                    gap: 12,
                    minHeight: 0,
                  }}
                >
                  {/* 記事4 */}
                  <ArticleCard header={safeText(A4.headline) || "記事4 見出し"}>
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: `${PHOTO_BOX.w}px 1fr`,
                        gridTemplateRows: `${PHOTO_BOX.h}px 1fr`,
                        gap: 12,
                        padding: 12,
                        height: "100%",
                        boxSizing: "border-box",
                        minHeight: 0,
                        overflow: "hidden",
                        alignItems: "start",
                      }}
                    >
                      <PhotoBox
                        img={IMG2}
                        style={{
                          width: PHOTO_BOX.w,
                          height: PHOTO_BOX.h,
                          justifySelf: "start",
                          alignSelf: "start",
                        }}
                      />
                      <div />
                      <div
                        style={{
                          gridColumn: "1 / span 2",
                          minHeight: 0,
                          height: "100%", // ★重要：本文が貫通しない
                          overflow: "hidden",
                        }}
                      >
                        <VBody text={safeText(A4.body) || "（本文省略）"} />
                      </div>
                    </div>
                  </ArticleCard>

                  {/* 記事3 */}
                  <ArticleCard header={safeText(A3.headline) || "記事3 見出し"}>
                    <div
                      style={{
                        padding: 14,
                        height: "100%",
                        boxSizing: "border-box",
                        minHeight: 0,
                        overflow: "hidden",
                      }}
                    >
                      <VBody text={safeText(A3.body) || "（本文省略）"} />
                    </div>
                  </ArticleCard>
                </div>
              </div>
            </Frame>
          </div>
        </div>
      </div>
    </div>
  )
}

export default NewspaperUI
