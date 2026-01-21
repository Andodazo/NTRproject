// server/routes/api/advance.post.ts
import { stockPriceRepository } from '../../repositories/stockPriceRepository'
import { generateNewsLogic } from './news_generate.post'

/**
 * 月次進行メインAPI
 * 処理：今月のデータを返しつつ、裏側で「来月のニュース」をAIに先行作成させる
 */
export default defineEventHandler(async (event) => {
  try {
    const body = await readBody<{ 
      scenarioId: string; 
      currentYearMonth: number; 
      initialBalance?: number; 
      monthlySaving?: number; // フロントからの月積立額
    }>(event);

    // 1. 今月のニュースを取得（メモリにあれば再利用、なければAI生成）
    let newsData = await stockPriceRepository.getCachedNews(body.scenarioId, body.currentYearMonth);
    if (!newsData) {
      newsData = await generateNewsLogic(body.scenarioId, body.currentYearMonth);
    }

    // 2. 資産と株価を取得（DB連携）
    let userStatus;
    if (body.initialBalance !== undefined) {
      // ゲーム開始時：積立額も含めてDBへ初期登録
      userStatus = await stockPriceRepository.initializeUserAccount(body.scenarioId, body.initialBalance, body.monthlySaving || 0, body.currentYearMonth);
    } else {
      // 進行中：最新ステータスをDBから取得
      userStatus = await stockPriceRepository.getUserStatus(body.scenarioId);
    }
    const stockData = await stockPriceRepository.getLatestStockPrice(body.scenarioId);

    // 3. 次月を計算し、フロントにデータを返した「直後の隙間時間」で来月分をAIに作らせる
    const nextMonth = calculateNextMonthInt(body.currentYearMonth);
    event.waitUntil((async () => {
      try {
        const nextNews = await generateNewsLogic(body.scenarioId, nextMonth);
        await stockPriceRepository.savePreGeneratedNews(body.scenarioId, nextMonth, nextNews);
      } catch (e) { console.error("次月の先行生成失敗:", e); }
    })());

    // 4. 今月の全データをフロントへ返却
    return { 
      ok: true, 
      data: { 
        issue: body.currentYearMonth, 
        balance: userStatus.balance, 
        stock: stockData, 
        news: newsData, 
        nextMonth 
      } 
    };
  } catch (error: any) {
    return { ok: false, message: error.message };
  }
});

/** 数値型(202601)を1ヶ月進めるロジック */
function calculateNextMonthInt(ym: number): number {
  const year = Math.floor(ym / 100);
  const month = ym % 100;
  let nextYear = year; let nextMonth = month + 1;
  if (nextMonth > 12) { nextYear += 1; nextMonth = 1; }
  return nextYear * 100 + nextMonth;
}