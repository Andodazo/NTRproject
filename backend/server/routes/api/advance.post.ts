import { stockPriceRepository } from '../../repositories/stockPriceRepository'
import { generateNewsLogic } from './news_generate.post'
import { handleApiError } from '../../utils/errorHandler'
import { BusinessError } from '../../utils/BusinessError'
import { APP_MESSAGES } from '../../utils/messages'

/**
 * 月次進行API（仲介役）
 * 「今」の箱詰め返却と、「次」の裏側仕込みを同時に行う。
 */
export default defineEventHandler(async (event) => {
  try {
    const body = await readBody<{ 
      scenarioId: string; 
      currentYearMonth: string; 
      initialBalance?: number; 
    }>(event);

    // 入力チェック
    if (!body?.scenarioId || !body?.currentYearMonth) {
      throw new BusinessError(APP_MESSAGES.ER004);
    }

    // --- 【表の仕事：今月の箱詰め】 ---

    // 1. ニュースの取得（まずメモリを確認、なければAIで作る）
    let newsData = await stockPriceRepository.getCachedNews(body.scenarioId, body.currentYearMonth);
    if (!newsData) {
      console.log(`[Base] キャッシュがないため、${body.currentYearMonth} のニュースを生成します`);
      newsData = await generateNewsLogic(body.scenarioId, body.currentYearMonth);
    }

    // 2. 株価の取得
    const stockData = await stockPriceRepository.getLatestStockPrice(body.scenarioId);

    // 3. 資産の確定
    let displayBalance: number;
    if (body.initialBalance !== undefined) {
      // 1回目：フロントからの値を採用して保持
      await stockPriceRepository.initializeUserAccount(body.scenarioId, body.initialBalance);
      displayBalance = body.initialBalance;
    } else {
      // 2回目以降：メモリ（保持済みデータ）から取得
      const status = await stockPriceRepository.getUserStatus(body.scenarioId);
      displayBalance = status.balance;
    }

    // --- 【裏の仕事：次月の「勝手に」仕込み】 ---

    // バックエンド側で時間を1ヶ月進める
    const nextMonth = calculateNextMonth(body.currentYearMonth);

    // レスポンス返却後に非同期で実行
    event.waitUntil((async () => {
      try {
        // 次月分がメモリにまだない場合のみ、先行生成して保持しておく
        const existingNextNews = await stockPriceRepository.getCachedNews(body.scenarioId, nextMonth);
        if (!existingNextNews) {
          console.log(`[Back-end] 次月(${nextMonth})のニュースを先行生成して保持します...`);
          const nextNews = await generateNewsLogic(body.scenarioId, nextMonth);
          await stockPriceRepository.savePreGeneratedNews(body.scenarioId, nextMonth, nextNews);
        }
      } catch (e) {
        console.error("[Back-end Error] 先行生成に失敗:", e);
      }
    })());

    // --- 【返却】今月のデータを一つの箱にまとめてフロントへ送る ---
    return {
      ...APP_MESSAGES.ER003,
      data: {
        issue: body.currentYearMonth,
        balance: displayBalance,
        stock: stockData,
        news: newsData,
        nextMonth: nextMonth // フロントに「次はこれ」と教える
      }
    };

  } catch (error) {
    // 全てのエラーを基盤の盾でキャッチ
    return handleApiError(error);
  }
});

/** 月計算ロジック */
function calculateNextMonth(ym: string): string {
  const [year, month] = ym.split('-').map(Number);
  const date = new Date(year, month, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}