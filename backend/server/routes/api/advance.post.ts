import { stockPriceRepository } from '../../repositories/stockPriceRepository'
import { generateNewsLogic } from './news_generate.post'
import { handleApiError } from '../../utils/errorHandler'
import { BusinessError } from '../../utils/BusinessError'
import { APP_MESSAGES } from '../../utils/messages'

/**
 * 月次進行API
 * 数値型年月(YYYYMM)と月積立額に対応。
 * 表側：今月のニュース・株価・資産を返却。
 * 裏側：次月のニュースを先行生成してメモリに保存。
 */
export default defineEventHandler(async (event) => {
  try {
    // 1. フロントから数値型(number)で年月と、積立額を受け取る
    const body = await readBody<{ 
      scenarioId: string; 
      currentYearMonth: number; // 数値型: 202601など
      initialBalance?: number;  // 初回のみ
      monthlySaving?: number;   // 初回のみ：月々の積立額
    }>(event);

    // バリデーション：必須項目チェック
    if (!body?.scenarioId || !body?.currentYearMonth) {
      throw new BusinessError(APP_MESSAGES.ER004);
    }

    // --- 【表の仕事：今月のパッケージ作成】 ---

    // ① ニュースをメモリから取得（なければAI生成を実行）
    let newsData = await stockPriceRepository.getCachedNews(body.scenarioId, body.currentYearMonth);
    if (!newsData) {
      // 兼任するAI生成ロジックを呼び出し
      newsData = await generateNewsLogic(body.scenarioId, body.currentYearMonth);
    }

    // ② 資産・株価をDBから取得（宇野さんのDBファイル待ち）
    let userStatus;
    if (body.initialBalance !== undefined) {
      // 【初回プレイ】初期資産と積立額をDBへ登録
      // 積立額(monthlySaving)も一緒に渡すように拡張しました
      userStatus = await stockPriceRepository.initializeUserAccount(
        body.scenarioId, 
        body.initialBalance, 
        body.monthlySaving || 0, // 送られてこない場合は0円
        body.currentYearMonth
      );
    } else {
      // 【2回目以降】DBから最新の状態（積立金が反映された資産額など）を取得
      userStatus = await stockPriceRepository.getUserStatus(body.scenarioId);
    }
    
    // 最新株価をDBから取得
    const stockData = await stockPriceRepository.getLatestStockPrice(body.scenarioId);

    // --- 【裏の仕事：次月の「勝手な」先行仕込み】 ---
    
    // 数値型(YYYYMM)を 1ヶ月 進める計算 (例: 202612 -> 202701)
    const nextMonth = calculateNextMonthInt(body.currentYearMonth);

    // レスポンス返却後に非同期で次月分を生成（waitUntilを使用）
    event.waitUntil((async () => {
      try {
        const existingNextNews = await stockPriceRepository.getCachedNews(body.scenarioId, nextMonth);
        if (!existingNextNews) {
          // 次月分をAIで生成し、メモリ(newsCache)に保管しておく
          const nextNews = await generateNewsLogic(body.scenarioId, nextMonth);
          await stockPriceRepository.savePreGeneratedNews(body.scenarioId, nextMonth, nextNews);
          console.log(`[Back-end] 次月(${nextMonth})の先行生成が完了しました`);
        }
      } catch (e) {
        console.error("[Back-end Error] 先行生成に失敗:", e);
      }
    })());

    // --- 【返却】全てのデータを統合してフロントへ送る ---
    return {
      ...APP_MESSAGES.ER003,
      data: {
        issue: body.currentYearMonth,
        balance: userStatus.balance, // DBから取得した残高
        stock: stockData,             // DBから取得した株価
        news: newsData,               // メモリから取得したニュース
        nextMonth: nextMonth          // フロントへ次回のキーとして数値を教える
      }
    };

  } catch (error) {
    // 共通エラーハンドラーへ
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