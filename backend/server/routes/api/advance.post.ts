// 自分のファイルの場所 (apiフォルダ) から見た、各ファイルへの正しい道筋を書きます
import { APP_MESSAGES } from '../../utils/messages'
import { BusinessError } from '../../utils/BusinessError'
import { aiLogic } from '../../utils/aiLogic'

// ↓ もし repositories フォルダが server の直下にあるなら、このパスになります
import { stockPriceRepository } from '../../repositories/stockPriceRepository'

export default defineEventHandler(async (event) => {
  // ... (あとのコードはそのまま)
  try {
    const body = await readBody<{ scenarioId: string; currentYearMonth: string }>(event);

    // デバッグログ：ターミナルに表示されます
    console.log('--- Request Body ---', body);

    if (!body?.scenarioId || !body?.currentYearMonth) {
      throw new BusinessError(APP_MESSAGES.ER004);
    }

    // おそらくこのあたり（22行目付近）でエラーが起きています
    const stock = await stockPriceRepository.getLatestStockPrice(body.scenarioId);
    const news = await aiLogic.generateNews(body.scenarioId);

    return {
      ...APP_MESSAGES.ER003,
      data: { stock, news }
    };

  } catch (error: any) {
    // 【最重要】ターミナルに本当のエラー理由を出す
    console.error('--- REAL ERROR DETAIL ---');
    console.error(error); 
    console.error('--------------------------');

    if (error instanceof BusinessError || error.name === 'BusinessError') {
      return error.appMessage;
    }

    // curlのレスポンスに原因を含める（一時的）
    throw createError({
      statusCode: 500,
      data: {
        ...APP_MESSAGES.ER010,
        originalError: error.message // ← これで理由がわかります
      }
    });
  }
});