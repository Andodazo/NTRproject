// server/routes/api/advance.post.ts
import { APP_MESSAGES } from '../../utils/messages'
import { BusinessError } from '../../utils/BusinessError'
import { stockPriceRepository } from '../../repositories/stockPriceRepository'

// aiLogic の代わりに、news_generate から関数を呼ぶ
import { generateNewsLogic } from './news_generate.post'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody<{ scenarioId: string; currentYearMonth: string }>(event);

    if (!body?.scenarioId || !body?.currentYearMonth) {
      throw new BusinessError(APP_MESSAGES.ER004);
    }

    // 1. 現在のデータを取得
    const stock = await stockPriceRepository.getLatestStockPrice(body.scenarioId);

    // 2. 【シーケンス図の裏側処理】
    // レスポンスを返した後に、裏で「次のニュース」を生成させる
    event.waitUntil((async () => {
      await generateNewsLogic(body.scenarioId);
    })());

    return {
      ...APP_MESSAGES.ER003,
      data: {
        nextMonth: "202602",
        stock,
        // ここでは「現在の」ニュースを返したい場合は、別途取得処理が必要
        news: "現在のニュースを表示中..." 
      }
    };

  } catch (error: any) {
    if (error instanceof BusinessError || error.name === 'BusinessError') {
      return error.appMessage;
    }
    throw createError({ statusCode: 500, data: APP_MESSAGES.ER010 });
  }
});