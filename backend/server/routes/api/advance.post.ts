import { defineEventHandler, readBody, createError, type H3Event } from 'h3'
import { stockPriceRepository } from '../../repositories/stockPriceRepository'
import { generateNewsLogic, type NewsResponse } from './news_generate.post'

/**
 * ==========================================
 * ニュース保持用キャッシュ (インメモリ)
 * DBには保存せず、サーバーが起動している間だけ保持します。
 * キー: "scenarioId-yearMonth" (例: "user123-202601")
 * ==========================================
 */
const newsMemoryCache = new Map<string, NewsResponse>();

/**
 * 【メイン司令塔：Advance】
 * 資産・株価の確定（DB）と、ニュース生成（AI & メモリ保持）を統合します。
 */
export default defineEventHandler(async (event: H3Event) => {
  const startTime = Date.now();
  
  try {
    // --- 1. リクエスト受信 ---
    const body = await readBody<{
      scenarioId: string;
      currentYearMonth: number;
      initialBalance?: number; 
      monthlySaving?: number; 
    }>(event);

    if (!body || !body.scenarioId) {
      throw createError({ statusCode: 400, message: '必要な情報(scenarioId)が不足しています。' });
    }

    console.log(`\n🚀 [Advance] 処理開始: シナリオ=${body.scenarioId} / ${body.currentYearMonth}`);

    // キャッシュを検索するためのキーを作成
    const cacheKey = `${body.scenarioId}-${body.currentYearMonth}`;

    // --- 2. 状態（資産と株価）の確定 [DB処理] ---
    // ここは従来通り、計算の正確性を担保するためDBから取得します
    let userBalance = 0;
    let prices: any[] = []; 

    if (body.initialBalance !== undefined) {
      // 【初回】アカウント初期化と初期データの取得
      const result = await stockPriceRepository.initializeUserAccount(
        body.scenarioId, 
        body.initialBalance, 
        body.monthlySaving || 0,
        body.currentYearMonth
      ) as { balance: number; prices: any[] };
      
      userBalance = result.balance;
      prices = result.prices || []; 
      console.log(`📊 DB初期化成功: 現在の残高 ${userBalance}円`);
    } else {
      // 【2ヶ月目以降】最新のユーザー状況をDBから読み出し
      const status = await stockPriceRepository.getUserStatus(body.scenarioId) as { balance: number; prices: any[] };
      
      userBalance = status.balance;
      prices = status.prices; 
      console.log(`📊 DB継続取得成功: 最新の残高 ${userBalance}円`);
    }

    // --- 3. ニュースデータの準備 [メモリ保持・AI連携] ---
    // DB（getCachedNews）は見に行かず、バックエンドの Map (newsMemoryCache) を確認します。
    let newsData: NewsResponse | null = newsMemoryCache.get(cacheKey) || null;
    
    if (newsData) {
      console.log(`✅ [Memory] 保持していたニュースを再利用しました: ${cacheKey}`);
    } else {
      console.log(`🤖 [AI] 新規ニュースを生成中...`);
      const dateStr = formatIntToDateStr(body.currentYearMonth);
      
      // DBから得た株価(prices)をAIに渡し、内容を同期させる
      newsData = await generateNewsLogic(dateStr, 8, [], Math.random() < 0.4, prices);
      
      // 生成したニュースをバックエンドで保持（DBではなくメモリに保存）
      newsMemoryCache.set(cacheKey, newsData);
    }

    // --- 4. 先行生成ロジック [バックグラウンド処理] ---
    const nextMonth = calculateNextMonthInt(body.currentYearMonth);
    const nextCacheKey = `${body.scenarioId}-${nextMonth}`;

    event.waitUntil((async () => {
      // 来月分がまだメモリにない場合だけ生成する
      if (!newsMemoryCache.has(nextCacheKey)) {
        try {
          const nextDateStr = formatIntToDateStr(nextMonth);
          // 来月分も現在の株価コンテキストを渡して生成
          const nextNews = await generateNewsLogic(nextDateStr, 8, [], Math.random() < 0.4, prices);
          
          // バックエンドのメモリに保持
          newsMemoryCache.set(nextCacheKey, nextNews);
          console.log(`💡 [Advance] 来月(${nextMonth})のニュースをメモリに先行確保完了`);
        } catch (e) {
          console.error("⚠️ 先行生成エラー:", e);
        }
      }
    })());

    // --- 5. 最終レスポンス ---
    console.log(`✅ [Advance] 完了！ 処理時間: ${Date.now() - startTime}ms`);
    
    return { 
      ok: true, 
      data: { 
        issue: body.currentYearMonth,
        balance: userBalance,   // DBのデータ
        prices: prices,         // DBのデータ
        news: newsData,         // メモリ上のデータ
        nextMonth: nextMonth
      } 
    };

  } catch (error: any) {
    console.error(`❌ [Advance Error]:`, error.message);
    return { ok: false, message: error.message || '予期せぬエラーが発生しました' };
  }
});

/** 補助関数: 年月を1ヶ月進める */
function calculateNextMonthInt(ym: number): number {
  const year = Math.floor(ym / 100);
  const month = ym % 100;
  return month >= 12 ? (year + 1) * 100 + 1 : ym + 1;
}

/** 補助関数: AI用日付文字列変換 */
function formatIntToDateStr(ym: number): string {
  const y = Math.floor(ym / 100);
  const m = String(ym % 100).padStart(2, '0');
  return `${y}-${m}-01`;
}