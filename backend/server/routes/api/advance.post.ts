import { defineEventHandler, readBody, createError } from 'h3';
// AI生成ロジックをインポート (前回作成したファイル)
import { generateNewsLogic, type NewsResponse } from './news_generate.post';

/**
 * =========================================================
 * サーバーサイド・メモリキャッシュ
 * =========================================================
 * 生成したニュースを一時的にメモリに保存します。
 * DBには保存せず、サーバー再起動で消える一時的なものです。
 */
const newsMemoryCache = new Map<string, NewsResponse>();

// --- 型定義 ---

interface AdvanceBody {
  userId: number;
  scenarioId: number;
  currentYearMonth: number | string; // 201005
  // 「次へ」ボタン押下時のみ送られてくる、現在の保有株リスト
  saveRows?: { industryId: number; numberShares: number }[];
}

interface SaveApiBody {
  userId: number;
  scenarioId: number;
  rows: { years: string; industryId: number; numberShares: number }[];
}

interface AdvanceResponse {
  ok: boolean;
  nextYearMonth: number;
  news: NewsResponse;
  debug?: any;
}

/**
 * =========================================================
 * メイン処理: Advance API
 * =========================================================
 */
export default defineEventHandler(async (event): Promise<AdvanceResponse> => {
  const requestId = `${Date.now()}`;
  const tag = `[Advance][${requestId}]`;

  try {
    // -----------------------------------------------------
    // Step 1. リクエスト受信とバリデーション
    // -----------------------------------------------------
    const body = await readBody<AdvanceBody>(event);
    console.log(tag, "1. リクエスト受信:", { userId: body.userId, ym: body.currentYearMonth });

    if (!body || !body.userId || !body.scenarioId || !body.currentYearMonth) {
      throw createError({ statusCode: 400, message: "必須パラメータが不足しています" });
    }

    // 数値型に統一
    const currentYmInt = Number(body.currentYearMonth);
    const nextYmInt = calculateNextMonthInt(currentYmInt);

    // -----------------------------------------------------
    // Step 2. DBへの保存 (Save API連携)
    // -----------------------------------------------------
    // フロントから保有株データが送られてきた場合のみ実行
    // ※ ここで直接DBを叩くのではなく、既存のAPI(/api/save)を再利用します
    if (body.saveRows && body.saveRows.length > 0) {
      console.log(tag, "2. DB保存を実行中 (Internal API Call)...");
      
      const savePayload: SaveApiBody = {
        userId: Number(body.userId),
        scenarioId: Number(body.scenarioId),
        rows: body.saveRows.map(r => ({
          years: String(currentYmInt), // 保存するのは「現在のターン」のデータ
          industryId: r.industryId,
          numberShares: r.numberShares
        }))
      };

      try {
        // サーバー内部から自身のAPIを呼び出す
        const saveRes = await $fetch('/api/save', { method: 'POST', body: savePayload }) as any;
        
        if (!saveRes.ok) {
            console.error(tag, "Save API Error Response:", saveRes);
            throw new Error("Save API returned false");
        }
        console.log(tag, "✔ DB保存成功");
      } catch (e: any) {
        console.error(tag, "✖ DB保存失敗:", e);
        // 保存失敗はクリティカルなのでエラーを返す
        throw createError({ statusCode: 500, message: "データの保存に失敗しました" });
      }
    } else {
        console.log(tag, "2. 保存データなし (スキップ)");
    }

    // -----------------------------------------------------
    // Step 3. AIニュース生成 (Gemini) - メモリキャッシュ使用
    // -----------------------------------------------------
    // 次のターンのニュースを取得します
    const cacheKey = `${body.scenarioId}-${nextYmInt}`;
    let newsData: NewsResponse | undefined = newsMemoryCache.get(cacheKey);

    if (!newsData) {
      console.log(tag, `3. AIニュース生成開始: ${nextYmInt} (Cache Miss)`);
      
      const dateStr = formatIntToDateStr(nextYmInt); // "2010-06-01"
      
      // ★ generateNewsLogic の呼び出し
      // DB保存は行わず、生成結果を受け取るだけ
      newsData = await generateNewsLogic(
        dateStr, // 日付 (これに基づいて生成)
        8,       // 記事数
        undefined, // カテゴリ(自動)
        Math.random() < 0.3, // 30%でフェイクニュース
        []       // ★株価コンテキストは空配列を渡す (AIは市場を知らずに書く)
      );
      
      // メモリに保存
      newsMemoryCache.set(cacheKey, newsData);
      console.log(tag, "✔ 生成完了 & キャッシュ保存");
    } else {
      console.log(tag, `✔ キャッシュを使用します: ${cacheKey}`);
    }

    // -----------------------------------------------------
    // Step 4. レスポンス返却
    // -----------------------------------------------------
    return {
      ok: true,
      nextYearMonth: nextYmInt,
      news: newsData,
      debug: { requestId, cached: !!newsMemoryCache.get(cacheKey) }
    };

  } catch (error: any) {
    console.error(tag, "Critical Error:", error);
    throw createError({ 
        statusCode: error.statusCode || 500, 
        message: error.message || "Internal Server Error" 
    });
  }
});

// --- 補助関数 ---

// 201005 -> 201006, 201012 -> 201101
function calculateNextMonthInt(ym: number): number {
  const year = Math.floor(ym / 100);
  const month = ym % 100;
  
  if (month >= 12) {
      return (year + 1) * 100 + 1;
  } else {
      return ym + 1;
  }
}

// 201006 -> "2010-06-01"
function formatIntToDateStr(ym: number): string {
  const y = Math.floor(ym / 100);
  const m = String(ym % 100).padStart(2, '0');
  return `${y}-${m}-01`;
}