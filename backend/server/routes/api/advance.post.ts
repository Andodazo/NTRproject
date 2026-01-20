import { stockPriceRepository } from '../../repositories/stockPriceRepository'
import { generateNewsLogic } from './news_generate.post'
import { handleApiError } from '../../utils/errorHandler'
import { BusinessError } from '../../utils/BusinessError'
import { APP_MESSAGES } from '../../utils/messages'

/**
 * 月次進行API
 * 数値型年月(YYYYMM)をベースに、表側の返却と裏側の先行生成を制御する。
 */
export default defineEventHandler(async (event) => {
  try {
    // 1. フロントから数値型(number)で年月を受け取る
    const body = await readBody<{ 
      scenarioId: string; 
      currentYearMonth: number; // 数値型: 202601など
      initialBalance?: number; 
    }>(event);

    if (!body?.scenarioId || !body?.currentYearMonth) {
      throw new BusinessError(APP_MESSAGES.ER004);
    }

    // --- 【表の仕事：今月のパッケージ作成】 ---

    // ① ニュースをメモリから取得（なければAI生成を即座に実行）
    let newsData = await stockPriceRepository.getCachedNews(body.scenarioId, body.currentYearMonth);
    if (!newsData) {
      newsData = await generateNewsLogic(body.scenarioId, body.currentYearMonth);
    }

    // ② 資産・株価をDBから取得（宇野さんのDBファイル待ち）
    let userStatus;
    if (body.initialBalance !== undefined) {
      // 初回プレイ：DBへ初期資産を登録
      userStatus = await stockPriceRepository.initializeUserAccount(body.scenarioId, body.initialBalance, body.currentYearMonth);
    } else {
      // 2回目以降：DBから最新の状態を取得
      userStatus = await stockPriceRepository.getUserStatus(body.scenarioId);
    }
    // DBから現在の株価リストを取得
    const stockData = await stockPriceRepository.getLatestStockPrice(body.scenarioId);

    // --- 【裏の仕事：次月の先行仕込み】 ---
    
    // 数値型(YYYYMM)を 1ヶ月 進める計算 (例: 202612 -> 202701)
    const nextMonth = calculateNextMonthInt(body.currentYearMonth);

    // フロントへのレスポンス完了後に、裏でAI生成を開始
    event.waitUntil((async () => {
      try {
        const existingNextNews = await stockPriceRepository.getCachedNews(body.scenarioId, nextMonth);
        if (!existingNextNews) {
          // AIに次月分を作らせてメモリに保持
          const nextNews = await generateNewsLogic(body.scenarioId, nextMonth);
          await stockPriceRepository.savePreGeneratedNews(body.scenarioId, nextMonth, nextNews);
          console.log(`[Back-end] 次月(${nextMonth})の仕込みが完了しました`);
        }
      } catch (e) {
        console.error("[Back-end Error] 先行生成に失敗:", e);
      }
    })());

    // --- 【返却】 ---
    return {
      ...APP_MESSAGES.ER003,
      data: {
        issue: body.currentYearMonth, // 受取時と同じ数値型で返す
        balance: userStatus.balance,
        stock: stockData,
        news: newsData,
        nextMonth: nextMonth          // フロントに「次はこれを送ってね」と数値を教える
      }
    };

  } catch (error) {
    return handleApiError(error);
  }
});

/** 数値型(YYYYMM)を+1ヶ月する関数 */
function calculateNextMonthInt(ym: number): number {
  const year = Math.floor(ym / 100);
  const month = ym % 100;
  let nextYear = year;
  let nextMonth = month + 1;
  if (nextMonth > 12) {
    nextYear += 1;
    nextMonth = 1;
  }
  return nextYear * 100 + nextMonth;
}