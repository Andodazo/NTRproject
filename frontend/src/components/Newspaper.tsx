// src/components/Newspaper.tsx
import type { NewsIssue } from "../lib/api"

export function Newspaper(props: { issue: NewsIssue | null }) {
  const issue = props.issue

  const titleText = issue
    ? `${issue.issue.category} に関するニュース（サンプル）`
    : "ニュース（読み込み中）"

  const articles = issue?.articles ?? []
  const lead = articles[0]
  const rest = articles.slice(1, 8) // 最大8記事

  return (
    <div className="h-full w-full border border-black bg-white">
      {/* ヘッダー */}
      <div className="flex items-center gap-3 border-b border-black px-4 py-3">
        <span className="inline-flex items-center justify-center border border-black px-3 py-1 text-[14px] font-bold">
          NEWS
        </span>
        <span className="text-[18px] font-bold">{titleText}</span>
      </div>

      <div className="p-6">
        {/* 先頭記事（大見出し） */}
        {lead ? (
          <div className="mb-6">
            <h2 className="text-[26px] font-bold leading-snug">{lead.title}</h2>
            <p className="mt-3 text-[15px] leading-relaxed">{lead.body}</p>
            <p className="mt-4 text-[14px]">
              ※ ここは後で(バックエンド（Gemini/ニュース取得）)から本文を受け取って表示する想定です。
            </p>
          </div>
        ) : (
          <div className="mb-6">
            <h2 className="text-[26px] font-bold leading-snug">（ニュースを取得中）</h2>
            <p className="mt-3 text-[15px] leading-relaxed">
              バックエンドから articles を受け取ったら、ここに表示されます。
            </p>
          </div>
        )}

        {/* 残り記事（新聞風：段組） */}
        <div className="columns-3 gap-8">
          {rest.map((a) => (
            <article key={a.id} className="mb-6 break-inside-avoid">
              <div className="border-t border-black pt-3">
                <h3 className="text-[16px] font-bold leading-snug">{a.title}</h3>
                <p className="mt-2 text-[13px] leading-relaxed">{a.body}</p>
              </div>
            </article>
          ))}
        </div>
      </div>
    </div>
  )
}
