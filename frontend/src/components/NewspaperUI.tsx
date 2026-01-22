// src/components/NewspaperUI.tsx
import React, { useMemo } from "react"

// --------------------
// Types (api.ts に寄せる)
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

  // 新聞表示エリア（この枠の中で新聞だけスクロール）
  // BuyPage 側の枠に合わせたい時に使う
  viewportWidth?: number | string
  viewportHeight?: number | string
}

/**
 * 目的：見本画像（2ページの枠配置）を優先して“崩れない”新聞UI
 * - 2ページ固定キャンバス
 * - 右ページ右上：新聞名/日付を「専用領域」に固定（記事に被らない）
 * - 記事枠は見本の形に寄せた固定スロット（サイズ違いあり）
 * - 写真枠は必ず4つ（slot 1..4）を所定位置に出す（なければ灰枠）
 * - 新聞だけ縦横スクロール（親の中）
 */

// --------------------
// Base sizes（定義書ベース＋見た目優先微調整）
// --------------------
const PAGE_W = 610
const PAGE_H = 1022
const PAGE_GAP = 6

// 外側余白（新聞キャンバスの余白）
const OUTER_PAD = 10

// ページ内の二重枠の内側余白（灰色のフチが太い想定）
const PAGE_PAD = 10

// 右上の「新聞名/日付」専用領域（記事に被らない）
const MAST_W = 76
const MAST_NAME_H = 394
const MAST_DATE_H = 94

// 右ページ：新聞名領域の左にある細い縦バー（見本の“見出し”縦帯っぽい）
const R_SIDE_STRIP_W = 58

// 見出し帯
const HEAD_H = 62

// 本文
const BODY_FONT = 14

// 写真枠（見本っぽさ優先：横長/正方形を使い分け）
const PHOTO_WIDE = { w: 300, h: 170 } // 右上（slot1）用
const PHOTO_SQ = { w: 190, h: 190 } // slot2,3,4

// --------------------
// 追い込み用微調整（ズレたらここだけ触る）
// --------------------
const TUNE_BORDER = 2 // 太枠線
const TUNE_GUTTER = 10 // 枠同士の隙間
const TUNE_INNER_GUTTER = 8 // 記事内の写真と本文の間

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
        headline: `サンプル見出し ${i + 1}`,
        body: "（本文省略）",
        category: "sample",
        labelJa: "サンプル",
        importance: 0,
      })
    }
  }
  return out
}

function pickImageBySlot(all: NewsArticle[], slotNo: 1 | 2 | 3 | 4) {
  return all.find((a) => a.image?.slot === slotNo)?.image
}

function dataUrl(img?: { contentType?: string; base64?: string }) {
  if (!img?.base64) return ""
  return `data:${img.contentType ?? "image/webp"};base64,${img.base64}`
}

type Rect = { x: number; y: number; w: number; h: number }

function Box({
  rect,
  className,
  style,
  children,
}: {
  rect: Rect
  className?: string
  style?: React.CSSProperties
  children?: React.ReactNode
}) {
  return (
    <div
      className={className ?? ""}
      style={{
        position: "absolute",
        left: rect.x,
        top: rect.y,
        width: rect.w,
        height: rect.h,
        ...style,
      }}
    >
      {children}
    </div>
  )
}

function VText({
  text,
  fontSize = BODY_FONT,
  bold,
  className,
  style,
}: {
  text: string
  fontSize?: number
  bold?: boolean
  className?: string
  style?: React.CSSProperties
}) {
  return (
    <div
      className={className ?? ""}
      style={{
        writingMode: "vertical-rl",
        textOrientation: "mixed",
        fontSize,
        lineHeight: 1.35,
        fontWeight: bold ? 800 : 400,
        color: "#000",
        ...style,
      }}
    >
      {text}
    </div>
  )
}

function HTitle({
  text,
  fontSize = 32,
}: {
  text: string
  fontSize?: number
}) {
  return (
    <div
      style={{
        height: HEAD_H,
        background: "#cfcfcf",
        borderBottom: `${TUNE_BORDER}px solid #000`,
        display: "flex",
        alignItems: "center",
        padding: "0 10px",
        fontSize,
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

function VTitleBar({
  text,
  w,
}: {
  text: string
  w: number
}) {
  return (
    <div
      style={{
        width: w,
        height: "100%",
        background: "#cfcfcf",
        borderLeft: `${TUNE_BORDER}px solid #000`,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <VText text={text} fontSize={34} bold />
    </div>
  )
}

function PhotoFrame({
  rect,
  img,
  label = "写真",
  fit = "cover",
}: {
  rect: Rect
  img?: { contentType?: string; base64?: string; alt?: string }
  label?: string
  fit?: "cover" | "contain"
}) {
  const src = dataUrl(img)
  return (
    <Box
      rect={rect}
      style={{
        border: `${TUNE_BORDER}px solid #000`,
        background: "#cfcfcf",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
      }}
    >
      {src ? (
        <img
          src={src}
          alt={img?.alt ?? "photo"}
          style={{ width: "100%", height: "100%", objectFit: fit }}
        />
      ) : (
        <span style={{ fontSize: 14, color: "#000" }}>{label}</span>
      )}
    </Box>
  )
}

type ArticleLayout = {
  // 記事全体枠
  outer: Rect
  // 見出し（横帯）を使うか
  hasHeader: boolean
  // 見出し縦帯を右側に付ける（見本の縦「見出し」っぽい）
  rightVBarW?: number
  // 写真枠（固定4枠のうちどれを置くか）
  photoSlot?: 1 | 2 | 3 | 4
  // 写真枠の座標（outer内の相対）
  photoRect?: Rect
  // 本文領域（outer内の相対）
  bodyRect: Rect
  // 見出し文字の向き（見本は基本横）
  headerFont?: number
}

// --------------------
// Layout template (見本画像の枠配置を優先)
// ※各Rectは「ページの内側キャンバス」座標系（0,0..pageInnerW,pageInnerH）
// --------------------
function buildLayouts(pageInnerW: number, pageInnerH: number) {
  const G = TUNE_GUTTER

  // 左ページ：上下2段 + 右上ブロックは“細い縦見出し帯＋大枠”の構造に寄せる
  const L_TOP_H = Math.round(pageInnerH * 0.50) - Math.floor(G / 2)
  const L_BTM_Y = L_TOP_H + G
  const L_BTM_H = pageInnerH - L_BTM_Y

  const L_TOP_LEFT_W = Math.round(pageInnerW * 0.42) - Math.floor(G / 2)
  const L_TOP_RIGHT_X = L_TOP_LEFT_W + G
  const L_TOP_RIGHT_W = pageInnerW - L_TOP_RIGHT_X

  const L_BTM_LEFT_W = Math.round(pageInnerW * 0.62) - Math.floor(G / 2)
  const L_BTM_RIGHT_X = L_BTM_LEFT_W + G
  const L_BTM_RIGHT_W = pageInnerW - L_BTM_RIGHT_X

  // 右ページ：右側に「縦見出し帯 + 新聞名/日付専用領域」
  const R_RESERVED = MAST_W + R_SIDE_STRIP_W + G
  const R_CONTENT_W = pageInnerW - R_RESERVED

  const R_TOP_H = Math.round(pageInnerH * 0.56) - Math.floor(G / 2)
  const R_BTM_Y = R_TOP_H + G
  const R_BTM_H = pageInnerH - R_BTM_Y

  // 右ページ：右側に“全文が縦に続く記事列”を置く（見本の右列）
  const R_RIGHT_COL_W = Math.round(R_CONTENT_W * 0.32)
  const R_LEFT_AREA_W = R_CONTENT_W - R_RIGHT_COL_W - G

  // 右ページ：下段は2分割（左小・右大）
  const R_BTM_LEFT_W = Math.round(R_LEFT_AREA_W * 0.42)
  const R_BTM_RIGHT_X = R_BTM_LEFT_W + G
  const R_BTM_RIGHT_W = R_LEFT_AREA_W - R_BTM_RIGHT_X

  // 左ページ記事（4つ）
  const L1: ArticleLayout = {
    outer: { x: 0, y: 0, w: L_TOP_LEFT_W, h: L_TOP_H },
    hasHeader: false, // 見本の左上は“見出し帯無し”っぽいので無し寄り
    bodyRect: { x: 10, y: 10, w: L_TOP_LEFT_W - 20, h: L_TOP_H - 20 },
  }

  // 左上右：見出し帯 + 写真(slot4) + 本文
  const L2: ArticleLayout = {
    outer: { x: L_TOP_RIGHT_X, y: 0, w: L_TOP_RIGHT_W, h: L_TOP_H },
    hasHeader: true,
    headerFont: 30,
    // 右上は小さい写真（見本の「写真」位置に寄せる）
    photoSlot: 4,
    photoRect: { x: 18, y: HEAD_H + 14, w: PHOTO_SQ.w, h: PHOTO_SQ.h },
    bodyRect: {
      x: 18 + PHOTO_SQ.w + TUNE_INNER_GUTTER,
      y: HEAD_H + 14,
      w: L_TOP_RIGHT_W - (18 + PHOTO_SQ.w + TUNE_INNER_GUTTER) - 18,
      h: L_TOP_H - (HEAD_H + 14) - 18,
    },
  }

  // 左下左：見出し帯 + 写真(slot3) + 本文（見本の左下“写真が左”）
  const L3: ArticleLayout = {
    outer: { x: 0, y: L_BTM_Y, w: L_BTM_LEFT_W, h: L_BTM_H },
    hasHeader: true,
    headerFont: 30,
    photoSlot: 3,
    photoRect: { x: 18, y: HEAD_H + 18, w: PHOTO_SQ.w, h: PHOTO_SQ.h },
    bodyRect: {
      x: 18 + PHOTO_SQ.w + TUNE_INNER_GUTTER,
      y: HEAD_H + 18,
      w: L_BTM_LEFT_W - (18 + PHOTO_SQ.w + TUNE_INNER_GUTTER) - 18,
      h: L_BTM_H - (HEAD_H + 18) - 18,
    },
  }

  // 左下右：見出し帯 + 本文（縦長寄り）
  const L4: ArticleLayout = {
    outer: { x: L_BTM_RIGHT_X, y: L_BTM_Y, w: L_BTM_RIGHT_W, h: L_BTM_H },
    hasHeader: true,
    headerFont: 28,
    bodyRect: { x: 18, y: HEAD_H + 18, w: L_BTM_RIGHT_W - 36, h: L_BTM_H - HEAD_H - 36 },
  }

  // 右ページ記事（4つ）
  // 右上左：メイン記事（見出し帯 + 横長写真 slot1 + 本文）
  const R1: ArticleLayout = {
    outer: { x: 0, y: 0, w: R_LEFT_AREA_W, h: R_TOP_H },
    hasHeader: true,
    headerFont: 30,
    photoSlot: 1,
    photoRect: { x: 18, y: HEAD_H + 16, w: PHOTO_WIDE.w, h: PHOTO_WIDE.h },
    bodyRect: {
      x: 18 + PHOTO_WIDE.w + TUNE_INNER_GUTTER,
      y: HEAD_H + 16,
      w: R_LEFT_AREA_W - (18 + PHOTO_WIDE.w + TUNE_INNER_GUTTER) - 18,
      h: R_TOP_H - (HEAD_H + 16) - 18,
    },
  }

  // 右ページ右列：全文縦列（見本の右側の長い記事）
  const R2: ArticleLayout = {
    outer: { x: R_LEFT_AREA_W + G, y: 0, w: R_RIGHT_COL_W, h: pageInnerH },
    hasHeader: true,
    headerFont: 26,
    bodyRect: { x: 18, y: HEAD_H + 18, w: R_RIGHT_COL_W - 36, h: pageInnerH - HEAD_H - 36 },
  }

  // 右ページ下左：小記事（見出し帯 + 写真 slot2 + 本文 + 小さい縦テキスト感）
  const R3: ArticleLayout = {
    outer: { x: 0, y: R_BTM_Y, w: R_BTM_LEFT_W, h: R_BTM_H },
    hasHeader: true,
    headerFont: 28,
    photoSlot: 2,
    photoRect: { x: 18, y: HEAD_H + 18, w: PHOTO_SQ.w, h: PHOTO_SQ.h },
    bodyRect: {
      x: 18 + PHOTO_SQ.w + TUNE_INNER_GUTTER,
      y: HEAD_H + 18,
      w: R_BTM_LEFT_W - (18 + PHOTO_SQ.w + TUNE_INNER_GUTTER) - 18,
      h: R_BTM_H - (HEAD_H + 18) - 18,
    },
  }

  // 右ページ下右：大記事（見出し帯 + 本文が太め）
  const R4: ArticleLayout = {
    outer: { x: R_BTM_RIGHT_X, y: R_BTM_Y, w: R_BTM_RIGHT_W, h: R_BTM_H },
    hasHeader: true,
    headerFont: 28,
    bodyRect: { x: 18, y: HEAD_H + 18, w: R_BTM_RIGHT_W - 36, h: R_BTM_H - HEAD_H - 36 },
  }

  return {
    left: [L1, L2, L3, L4],
    right: [R1, R2, R3, R4],
    rightMeta: {
      // 右ページ：記事領域（=右上の新聞名/日付や縦帯を除いた領域）
      contentW: R_CONTENT_W,
      stripW: R_SIDE_STRIP_W,
      reservedW: R_RESERVED,
    },
  }
}

function Article({
  layout,
  article,
  allArticles,
  fallbackHeader,
}: {
  layout: ArticleLayout
  article: NewsArticle
  allArticles: NewsArticle[]
  fallbackHeader: string
}) {
  const headline = safeText(article.headline) || fallbackHeader
  const body = safeText(article.body) || "（本文省略）"

  const img =
    layout.photoSlot ? pickImageBySlot(allArticles, layout.photoSlot) : undefined

  return (
    <Box
      rect={layout.outer}
      style={{
        border: `${TUNE_BORDER}px solid #000`,
        background: "#fff",
        overflow: "hidden",
      }}
    >
      {layout.hasHeader ? <HTitle text={headline} fontSize={layout.headerFont ?? 30} /> : null}

      {/* body area */}
      <div
        style={{
          position: "relative",
          width: "100%",
          height: layout.hasHeader ? `calc(100% - ${HEAD_H}px)` : "100%",
          background: "#fff",
        }}
      >
        {/* 写真枠 */}
        {layout.photoRect && layout.photoSlot ? (
          <PhotoFrame
            rect={layout.photoRect}
            img={img}
            fit={layout.photoSlot === 1 ? "cover" : "cover"}
          />
        ) : null}

        {/* 本文（縦書き） */}
        <Box
          rect={layout.bodyRect}
          style={{
            overflow: "hidden",
          }}
        >
          <VText text={body} fontSize={BODY_FONT} />
        </Box>
      </div>
    </Box>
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
  viewportHeight = PAGE_H + OUTER_PAD * 2,
}: Props) {
  const normalized = useMemo(() => normalizeArticles(articles, 8), [articles])

  // 重要度順に割り当て（枠の大きい所へ優先配置）
  // 右ページ：R1(最大) R2(右列) R4(大) R3(小)
  // 左ページ：L2(大) L3(大) L1(中) L4(縦長)
  const a = normalized
  const map = {
    R1: a[0],
    R2: a[1],
    R4: a[2],
    R3: a[3],
    L2: a[4],
    L3: a[5],
    L1: a[6],
    L4: a[7],
  }

  const innerW = PAGE_W * 2 + PAGE_GAP + OUTER_PAD * 2
  const innerH = PAGE_H + OUTER_PAD * 2

  const pageInnerW = PAGE_W - PAGE_PAD * 2
  const pageInnerH = PAGE_H - PAGE_PAD * 2

  const layouts = buildLayouts(pageInnerW, pageInnerH)

  const paperName = safeText(issue?.paperName) || "日本経済新聞（架空）"
  const dateText = fmtDate(issue) || "2023-06-01 木曜"

  return (
    <div className={className ?? ""}>
      {/* 新聞だけ縦横スクロール */}
      <div
        style={{
          width: viewportWidth,
          height: viewportHeight,
          overflow: "auto",
          background: "#fff",
          border: "1px solid #000",
        }}
      >
        {/* これが横スクロールの鍵：内側を必ず2ページ幅にする */}
        <div
          style={{
            position: "relative",
            width: innerW,
            minWidth: innerW,
            height: innerH,
          }}
        >
          {/* キャンバス余白 */}
          <div
            style={{
              position: "absolute",
              left: OUTER_PAD,
              top: OUTER_PAD,
              width: PAGE_W * 2 + PAGE_GAP,
              height: PAGE_H,
            }}
          >
            {/* ========== Left Page ========== */}
            <div
              style={{
                position: "absolute",
                left: 0,
                top: 0,
                width: PAGE_W,
                height: PAGE_H,
                background: "#cfcfcf",
                border: "1px solid #000",
                padding: PAGE_PAD,
                boxSizing: "border-box",
              }}
            >
              <div
                style={{
                  position: "relative",
                  width: "100%",
                  height: "100%",
                  background: "#cfcfcf",
                  border: `${TUNE_BORDER}px solid #000`,
                  boxSizing: "border-box",
                }}
              >
                <div style={{ position: "absolute", inset: PAGE_PAD, background: "#cfcfcf" }}>
                  <div style={{ position: "relative", width: "100%", height: "100%" }}>
                    {/* 左ページ4記事（見本寄せ） */}
                    <Article layout={layouts.left[0]} article={map.L1} allArticles={a} fallbackHeader="見出し" />
                    <Article layout={layouts.left[1]} article={map.L2} allArticles={a} fallbackHeader="見出し" />
                    <Article layout={layouts.left[2]} article={map.L3} allArticles={a} fallbackHeader="見出し" />
                    <Article layout={layouts.left[3]} article={map.L4} allArticles={a} fallbackHeader="見出し" />

                    {/* 左下の小さいフッター（見本の左下っぽく） */}
                    <div
                      style={{
                        position: "absolute",
                        left: 6,
                        bottom: 2,
                        fontSize: 12,
                        color: "#000",
                      }}
                    >
                      {paperName} / {dateText}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* ========== Right Page ========== */}
            <div
              style={{
                position: "absolute",
                left: PAGE_W + PAGE_GAP,
                top: 0,
                width: PAGE_W,
                height: PAGE_H,
                background: "#cfcfcf",
                border: "1px solid #000",
                padding: PAGE_PAD,
                boxSizing: "border-box",
              }}
            >
              <div
                style={{
                  position: "relative",
                  width: "100%",
                  height: "100%",
                  background: "#cfcfcf",
                  border: `${TUNE_BORDER}px solid #000`,
                  boxSizing: "border-box",
                }}
              >
                {/* 内側キャンバス */}
                <div style={{ position: "absolute", inset: PAGE_PAD, background: "#cfcfcf" }}>
                  <div style={{ position: "relative", width: "100%", height: "100%" }}>
                    {/* 右ページ記事領域（= masthead & strip を除いた幅） */}
                    <div
                      style={{
                        position: "absolute",
                        left: 0,
                        top: 0,
                        bottom: 0,
                        width: layouts.rightMeta.contentW,
                      }}
                    >
                      <div style={{ position: "relative", width: "100%", height: "100%" }}>
                        <Article layout={layouts.right[0]} article={map.R1} allArticles={a} fallbackHeader="見出し" />
                        <Article layout={layouts.right[1]} article={map.R2} allArticles={a} fallbackHeader="見出し" />
                        <Article layout={layouts.right[2]} article={map.R3} allArticles={a} fallbackHeader="見出し" />
                        <Article layout={layouts.right[3]} article={map.R4} allArticles={a} fallbackHeader="見出し" />
                      </div>
                    </div>

                    {/* 右ページ：縦“見出し帯”（見本の右側の縦バー） */}
                    <div
                      style={{
                        position: "absolute",
                        right: MAST_W + 0,
                        top: 0,
                        width: layouts.rightMeta.stripW,
                        height: "100%",
                        background: "#cfcfcf",
                        borderLeft: `${TUNE_BORDER}px solid #000`,
                        borderRight: `${TUNE_BORDER}px solid #000`,
                        boxSizing: "border-box",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <VText text="見出し" fontSize={34} bold />
                    </div>

                    {/* 右上：新聞名/日付（記事に被らない専用領域） */}
                    <div
                      style={{
                        position: "absolute",
                        right: 0,
                        top: 0,
                        width: MAST_W,
                        height: "100%",
                        background: "#cfcfcf",
                        borderLeft: `${TUNE_BORDER}px solid #000`,
                        boxSizing: "border-box",
                      }}
                    >
                      <div style={{ position: "relative", width: "100%", height: "100%" }}>
                        {/* 新聞名 */}
                        <div
                          style={{
                            position: "absolute",
                            left: 0,
                            top: 0,
                            width: "100%",
                            height: MAST_NAME_H,
                            borderBottom: `${TUNE_BORDER}px solid #000`,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            background: "#cfcfcf",
                            boxSizing: "border-box",
                          }}
                        >
                          <VText text={paperName} fontSize={36} bold />
                        </div>
                        {/* 日付 */}
                        <div
                          style={{
                            position: "absolute",
                            left: 0,
                            top: MAST_NAME_H,
                            width: "100%",
                            height: MAST_DATE_H,
                            borderBottom: `${TUNE_BORDER}px solid #000`,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            background: "#cfcfcf",
                            boxSizing: "border-box",
                          }}
                        >
                          <VText text={dateText} fontSize={18} bold />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* 右ページ外枠の内側に“もう一段”枠っぽさを出す */}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default NewspaperUI
