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
const PHOTO_BOX = { w: 300, h: 190 }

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

// --------------------
// Small UI parts
// --------------------
function Frame({
  children,
  style,
}: {
  children: React.ReactNode
  style?: React.CSSProperties
}) {
  return (
    <div
      style={{
        background: BG,
        border: `${BORDER_OUT}px solid #000`,
        padding: 10,
        boxSizing: "border-box",
        overflow: "hidden", // ★はみ出しクリップ（侵食対策）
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
          overflow: "hidden",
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
            overflow: "hidden",
          }}
        >
          <div
            style={{
              width: "100%",
              height: "100%",
              position: "relative",
              overflow: "hidden",
              minWidth: 0,
              minHeight: 0,
            }}
          >
            {children}
          </div>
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
        minWidth: 0,
      }}
    >
      {text}
    </div>
  )
}

/**
 * ✅ “新聞っぽく”縦書きで折り返す
 * - ここで \n を勝手に挿入しない（＝列が増えすぎて侵食する原因になる）
 * - 代わりに CSS の折り返しを強化
 * - それでも長すぎる分は「枠内でクリップ」する（新聞の続きは次面、みたいな見え方）
 */
function VBody({ text }: { text: string }) {
  return (
    <div
      style={{
        writingMode: "vertical-rl",
        textOrientation: "mixed",

        fontSize: BODY_FONT,
        lineHeight: 1.55,
        color: "#000",

        // ★枠内で完結（侵食防止の本体）
        width: "100%",
        height: "100%",
        minWidth: 0,
        minHeight: 0,
        maxWidth: "100%",
        maxHeight: "100%",
        overflow: "hidden",
        boxSizing: "border-box",

        // ★端で切れないように少し余白
        paddingInline: 8,
        paddingBlock: 4,

        // ★改行は活かす（ユーザーが入れた \n はそのまま）
        whiteSpace: "pre-wrap",

        // ★長文（スペース無し）でも折り返す
        wordBreak: "break-all",
        overflowWrap: "anywhere",

        // ★日本語の禁則っぽさを少し良くする（対応ブラウザなら）
        lineBreak: "strict" as any,
      }}
    >
      {safeText(text)}
    </div>
  )
}

function BodyBox({
  children,
  style,
}: {
  children: React.ReactNode
  style?: React.CSSProperties
}) {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        minWidth: 0,
        minHeight: 0,
        overflow: "hidden",
        boxSizing: "border-box",
        ...style,
      }}
    >
      {children}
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
        boxSizing: "border-box",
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
        minWidth: 0, // ★重要（グリッド内の侵食防止）
      }}
    >
      {noHeader ? null : <HeaderBar text={header} />}
      <div style={{ minHeight: 0, minWidth: 0, overflow: "hidden" }}>{children}</div>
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
          overflowX: "auto",
          overflowY: "hidden",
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
                  gridTemplateColumns: "0.9fr 1.1fr", // 6を少し狭め、5を少し広め
                  gridTemplateRows: "0.46fr 0.54fr",
                  gap: 12,
                  minHeight: 0,
                  minWidth: 0,
                  overflow: "hidden",
                }}
              >
                {/* 記事6（普通の見出し＋本文） */}
                <ArticleCard header={safeText(A6.headline) || "記事6 見出し"}>
                  <BodyBox style={{ padding: 14 }}>
                    <VBody text={safeText(A6.body) || "（本文省略）"} />
                  </BodyBox>
                </ArticleCard>

                {/* 記事5（写真＋本文：写真の下にも本文を表示） */}
                <ArticleCard header={safeText(A5.headline) || "記事5 見出し"}>
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: `${PHOTO_BOX.w}px minmax(0, 1fr)`,
                      gridTemplateRows: `${PHOTO_BOX.h}px minmax(0, 1fr)`, // ★上=写真高さ / 下=本文
                      gap: 12,
                      padding: 12,
                      boxSizing: "border-box",
                      height: "100%",
                      minHeight: 0,
                      minWidth: 0,
                      overflow: "hidden",
                      alignItems: "start",
                    }}
                  >
                    {/* 写真：左上 */}
                    <PhotoBox
                      img={IMG4}
                      style={{
                        width: PHOTO_BOX.w,
                        height: PHOTO_BOX.h,
                        justifySelf: "start",
                        alignSelf: "start",
                      }}
                    />

                    {/* 右上は空白（新聞っぽい余白） */}
                    <div style={{ minWidth: 0, minHeight: 0 }} />

                    {/* 本文：2列ぶち抜き（写真の下に回り込む） */}
                    <BodyBox style={{ gridColumn: "1 / span 2" }}>
                      <VBody text={safeText(A5.body) || "（本文省略）"} />
                    </BodyBox>
                  </div>
                </ArticleCard>


                {/* 記事8 */}
                <ArticleCard header={safeText(A8.headline) || "記事8 見出し"}>
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: `${PHOTO_BOX.w}px minmax(0, 1fr)`,
                      gridTemplateRows: `${PHOTO_BOX.h}px minmax(0, 1fr)`,
                      gap: 12,
                      padding: 12,
                      height: "100%",
                      boxSizing: "border-box",
                      minHeight: 0,
                      minWidth: 0,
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
                    <div style={{ minWidth: 0, minHeight: 0 }} />
                    <BodyBox style={{ gridColumn: "1 / span 2" }}>
                      <VBody text={safeText(A8.body) || "（本文省略）"} />
                    </BodyBox>
                  </div>
                </ArticleCard>

                {/* 記事7 */}
                <ArticleCard header={safeText(A7.headline) || "記事7 見出し"}>
                  <BodyBox style={{ padding: 14 }}>
                    <VBody text={safeText(A7.body) || "（本文省略）"} />
                  </BodyBox>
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
                RIGHT PAGE (記事2/1 + 見出し1縦 + 新聞名/日付 + 記事4/3)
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
                  minWidth: 0,
                  overflow: "hidden",
                }}
              >
                {/* 上段：記事2 / (写真+記事1本文) / 見出し1縦 / 新聞名日付 */}
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: `minmax(0, 1fr) minmax(0, 1.05fr) ${H1_COL_W}px ${MAST_COL_W}px`,
                    gap: 8,
                    minHeight: 0,
                    minWidth: 0,
                    overflow: "hidden",
                  }}
                >
                  {/* 記事2 */}
                  <ArticleCard header={safeText(A2.headline) || "記事2 見出し"}>
                    <BodyBox style={{ padding: 14 }}>
                      <VBody text={safeText(A2.body) || "（本文省略）"} />
                    </BodyBox>
                  </ArticleCard>

                  {/* 中：写真 + 記事1本文（隙間なし・貫通なし） */}
                  <div
                    style={{
                      background: PAPER_BG,
                      border: `${BORDER_OUT}px solid #000`,
                      display: "grid",
                      gridTemplateRows: "0.36fr 0.64fr",
                      gap: 0,
                      minHeight: 0,
                      minWidth: 0,
                      overflow: "hidden",
                    }}
                  >
                    <PhotoBox
                      img={IMG1}
                      style={{
                        width: "100%",
                        height: "100%",
                        border: "0px",
                        borderBottom: `${BORDER_OUT}px solid #000`,
                        boxSizing: "border-box",
                      }}
                    />
                    <BodyBox style={{ padding: 14 }}>
                      <VBody text={safeText(A1.body) || "（本文省略）"} />
                    </BodyBox>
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
                      minWidth: 0,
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
                        maxHeight: "100%",
                        overflow: "hidden",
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
                      minWidth: 0,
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
                    minWidth: 0,
                    overflow: "hidden",
                  }}
                >
                  {/* 記事4 */}
                  <ArticleCard header={safeText(A4.headline) || "記事4 見出し"}>
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: `${PHOTO_BOX.w}px minmax(0, 1fr)`,
                        gridTemplateRows: `${PHOTO_BOX.h}px minmax(0, 1fr)`,
                        gap: 12,
                        padding: 12,
                        height: "100%",
                        boxSizing: "border-box",
                        minHeight: 0,
                        minWidth: 0,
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
                      <div style={{ minWidth: 0, minHeight: 0 }} />
                      <BodyBox style={{ gridColumn: "1 / span 2" }}>
                        <VBody text={safeText(A4.body) || "（本文省略）"} />
                      </BodyBox>
                    </div>
                  </ArticleCard>

                  {/* 記事3 */}
                  <ArticleCard header={safeText(A3.headline) || "記事3 見出し"}>
                    <BodyBox style={{ padding: 14 }}>
                      <VBody text={safeText(A3.body) || "（本文省略）"} />
                    </BodyBox>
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
