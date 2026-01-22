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

  // この枠の中で新聞だけスクロール
  viewportWidth?: number | string
  viewportHeight?: number | string

  // ページを大きくして記事が小さくなりすぎるのを防ぐ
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

const OUTER_PAD = 12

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

// 写真枠（レイアウトイメージ基準で “端に寄せる”）
const PHOTO_TOP_W = 1 // 右上の写真セルはセルを全面に使う（この値は使わない）
const PHOTO_BOX = { w: 300, h: 190 } // 記事5/8/4の写真サイズ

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

function VBody({ text }: { text: string }) {
  return (
    <div
      style={{
        writingMode: "vertical-rl",
        textOrientation: "mixed",
        fontSize: BODY_FONT,
        lineHeight: 1.45,
        color: "#000",
        height: "100%",
        overflow: "hidden",
      }}
    >
      {text}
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
      <div style={{ minHeight: 0 }}>{children}</div>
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
  viewportHeight = 720,
  pageWidth = DEFAULT_PAGE_W,
  pageHeight = DEFAULT_PAGE_H,
  pageGap = DEFAULT_PAGE_GAP,
}: Props) {
  const a = useMemo(() => normalizeArticles(articles, 8), [articles])

  // レイアウトイメージ準拠の割り当て
  // 右: 記事1/2/3/4（重要）
  // 左: 記事5/6/7/8（残り）
  const A1 = a[0]
  const A2 = a[1]
  const A3 = a[2]
  const A4 = a[3]
  const A5 = a[4]
  const A6 = a[5]
  const A7 = a[6]
  const A8 = a[7]

  // 写真スロット割り当て（あなたの JSON slot 1..4 を想定）
  const IMG1 = pickImageBySlot(a, 1) // 右上の写真セル
  const IMG2 = pickImageBySlot(a, 2) // 記事4写真
  const IMG3 = pickImageBySlot(a, 3) // 記事8写真
  const IMG4 = pickImageBySlot(a, 4) // 記事5写真

  const paperName = safeText(issue?.paperName) || "日本経済新聞（架空）"
  const dateText = fmtDate(issue) || "2023-06-01 木曜"

  const innerW = pageWidth * 2 + pageGap + OUTER_PAD * 2
  const innerH = pageHeight + OUTER_PAD * 2

  return (
    <div className={className ?? ""}>
      <div
        style={{
          width: viewportWidth,
          height: viewportHeight,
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
                  gridTemplateColumns: "1.05fr 0.95fr",
                  gridTemplateRows: "0.46fr 0.54fr",
                  gap: 12,
                  minHeight: 0,
                }}
              >
                {/* 上段 左：記事6本文（見出し無し） */}
                <ArticleCard header={A6.headline || "記事6"} noHeader>
                  <div style={{ padding: 14, height: "100%", boxSizing: "border-box" }}>
                    <VBody text={safeText(A6.body) || "（本文省略）"} />
                  </div>
                </ArticleCard>

                {/* 上段 右：左に「記事6見出し」縦帯 + 右に記事5 */}
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "74px 1fr",
                    gap: 12,
                    minHeight: 0,
                  }}
                >
                  {/* 記事6 見出し縦帯 */}
                  <div
                    style={{
                      background: PAPER_BG,
                      border: `${BORDER_OUT}px solid #000`,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      padding: 6,
                      boxSizing: "border-box",
                    }}
                  >
                    <div
                      style={{
                        writingMode: "vertical-rl",
                        textOrientation: "mixed",
                        fontSize: 28,
                        fontWeight: 900,
                        color: "#000",
                        lineHeight: 1.1,
                      }}
                    >
                      {safeText(A6.headline) || "記事6 見出し"}
                    </div>
                  </div>

                  {/* 記事5：見出し / 写真 / 本文（写真は端に寄せる） */}
                  <ArticleCard header={safeText(A5.headline) || "記事5 見出し"}>
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: `${PHOTO_BOX.w}px 1fr`,
                        gridTemplateRows: "auto 1fr",
                        gap: 12,
                        padding: 12,
                        boxSizing: "border-box",
                        height: "100%",
                        minHeight: 0,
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
                      <div style={{ minHeight: 0 }}>
                        <VBody text={safeText(A5.body) || "（本文省略）"} />
                      </div>

                      {/* 2段目：本文を下にも伸ばしたいので左は空セル */}
                      <div />
                      <div />
                    </div>
                  </ArticleCard>
                </div>

                {/* 下段 左：記事8（見出し/写真/本文） */}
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
                      alignItems: "start",
                    }}
                  >
                    {/* 写真：左上の端に寄せる */}
                    <PhotoBox
                      img={IMG3}
                      style={{
                        width: PHOTO_BOX.w,
                        height: PHOTO_BOX.h,
                        justifySelf: "start",
                        alignSelf: "start",
                      }}
                    />
                    {/* 右上は空白（本文が下で広がる見た目に近づける） */}
                    <div />

                    {/* 本文：2列ぶち抜き（写真の下〜右側に広がる） */}
                    <div style={{ gridColumn: "1 / span 2", minHeight: 0 }}>
                      <VBody text={safeText(A8.body) || "（本文省略）"} />
                    </div>
                  </div>
                </ArticleCard>

                {/* 下段 右：記事7（見出し/本文） */}
                <ArticleCard header={safeText(A7.headline) || "記事7 見出し"}>
                  <div style={{ padding: 14, height: "100%", boxSizing: "border-box" }}>
                    <VBody text={safeText(A7.body) || "（本文省略）"} />
                  </div>
                </ArticleCard>

                {/* 左下のフッター（小さく） */}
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
                RIGHT PAGE (記事2/1 + 新聞名/日付 + 記事4/3)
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
                {/* 上段：左(記事2) / 中(写真+記事1本文) / 右(新聞名/日付) */}
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1.05fr " + `${MAST_COL_W}px`,
                    gap: 12,
                    minHeight: 0,
                  }}
                >
                  {/* 記事2：見出し/本文 */}
                  <ArticleCard header={safeText(A2.headline) || "記事2 見出し"}>
                    <div style={{ padding: 14, height: "100%", boxSizing: "border-box" }}>
                      <VBody text={safeText(A2.body) || "（本文省略）"} />
                    </div>
                  </ArticleCard>

                  {/* 中：上に写真セル、下に記事1本文 */}
                  <div
                    style={{
                      display: "grid",
                      gridTemplateRows: "0.36fr 0.64fr",
                      gap: 12,
                      minHeight: 0,
                    }}
                  >
                    {/* 写真セル（上端に寄せる） */}
                    <PhotoBox img={IMG1} style={{ width: "100%", height: "100%" }} />

                    {/* 記事1本文（見出し無し） */}
                    <div
                      style={{
                        background: PAPER_BG,
                        border: `${BORDER_OUT}px solid #000`,
                        padding: 14,
                        boxSizing: "border-box",
                        minHeight: 0,
                      }}
                    >
                      <VBody text={safeText(A1.body) || "（本文省略）"} />
                    </div>
                  </div>

                  {/* 新聞名/日付（専用列：記事に被らない） */}
                  <div
                    style={{
                      background: BG,
                      border: `${BORDER_OUT}px solid #000`,
                      display: "grid",
                      gridTemplateRows: `${MAST_NAME_H}px ${MAST_DATE_H}px 1fr`,
                      overflow: "hidden",
                    }}
                  >
                    <div
                      style={{
                        borderBottom: `${BORDER_OUT}px solid #000`,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        padding: 6,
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

                    {/* 下は空き（見本の余白感） */}
                    <div />
                  </div>
                </div>

                {/* 下段：左(記事4) / 右(記事3) */}
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1.05fr 0.95fr",
                    gap: 12,
                    minHeight: 0,
                  }}
                >
                  {/* 記事4：見出し/写真/本文（写真は左上端） */}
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

                      <div style={{ gridColumn: "1 / span 2", minHeight: 0 }}>
                        <VBody text={safeText(A4.body) || "（本文省略）"} />
                      </div>
                    </div>
                  </ArticleCard>

                  {/* 記事3：見出し/本文 */}
                  <ArticleCard header={safeText(A3.headline) || "記事3 見出し"}>
                    <div style={{ padding: 14, height: "100%", boxSizing: "border-box" }}>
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
