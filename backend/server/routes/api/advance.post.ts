// server/routes/api/advance.post.ts
import { handleApiError } from '../../utils/errorHandler'
import { stockPriceRepository } from '../../repositories/stockPriceRepository' // これを追加
import { generateNewsLogic } from './news_generate.post'
// APP_MESSAGES も必要に応じて
import { APP_MESSAGES } from '../../utils/messages'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody<{ scenarioId: string; currentYearMonth: string }>(event);

    // 1. 【中継】今月分のデータを取得してフロントへ送る準備
    const stock = await stockPriceRepository.getLatestStockPrice(body.scenarioId);
    const currentNews = await generateNewsLogic(body.scenarioId, body.currentYearMonth);

    // 2. 【並列処理】レスポンスを返すと同時に、裏で「次月」を計算してループ生成
    const nextMonth = calculateNextMonth(body.currentYearMonth);

    event.waitUntil((async () => {
      try {
        console.log(`[Parallel] 次月 ${nextMonth} の新聞を裏で作成中...`);
        // 裏でAIを実行
        await generateNewsLogic(body.scenarioId, nextMonth);
        // ここでDB保存関数などを呼ぶ（中継役の仕事）
      } catch (e) {
        handleApiError(e); // 裏側のエラーもログに残す
      }
    })());

    // 3. フロントへデータを送信（json形式）
    return {
      ...APP_MESSAGES.ER003,
      data: {
        issue: body.currentYearMonth,
        stock,
        news: currentNews,
        nextMonth: nextMonth
      }
    };

  } catch (error) {
    // 全てのエラーを基盤側で「翻訳」して返す
    return handleApiError(error);
  }
});

function calculateNextMonth(ym: string): string {
  const year = parseInt(ym.substring(0, 4));
  const month = parseInt(ym.substring(4, 6));
  const date = new Date(year, month, 1);
  return `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}`;
}