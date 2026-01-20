import { APP_MESSAGES } from '../../utils/messages'
import { BusinessError } from '../../utils/BusinessError'
import { handleApiError } from '../../utils/errorHandler'
import { stockPriceRepository } from '../../repositories/stockPriceRepository'
import { generateNewsLogic } from './news_generate.post'

/**
 * 進行（Advance）API
 * 役割：フロントには「今」のデータを即座に箱詰めして返し、
 * 裏側では「次月」へ時間を進めてデータを先行生成・保存しておく仲介役。
 */
export default defineEventHandler(async (event) => {
  try {
    // 1. フロントから「表示したい年月」と「初期金額（初回のみ）」を受け取る
    const body = await readBody<{ 
      scenarioId: string; 
      currentYearMonth: string; 
      initialBalance?: number; 
    }>(event);

    if (!body?.scenarioId || !body?.currentYearMonth) {
      throw new BusinessError(APP_MESSAGES.ER004);
    }

    // --- 【表の仕事：今月の箱詰め】 ---
    
    // ① DBから株価取得、AIにニュース生成を「同時に」依頼（中継）
    // ※2回目以降、ニュースが既にDBにある場合は、generateNewsLogic内でDB参照に切り替える想定
    const [stockData, newsData] = await Promise.all([
      stockPriceRepository.getLatestStockPrice(body.scenarioId),
      generateNewsLogic(body.scenarioId, body.currentYearMonth)
    ]);

    // ② 資産状況の確定（1回目はフロント値、2回目はDB値）
    let displayBalance: number;
    if (body.initialBalance !== undefined) {
      // 【初回】利用者が決めた初期金額をDBに格納
      await stockPriceRepository.initializeUserAccount(body.scenarioId, body.initialBalance, body.currentYearMonth);
      displayBalance = body.initialBalance;
    } else {
      // 【継続】前回の結果をDBから取得（処理機能記述No.3〜7の計算結果）
      const userStatus = await stockPriceRepository.getUserStatus(body.scenarioId);
      displayBalance = userStatus.balance;
    }

    // --- 【裏の仕事：次月の仕込み】 ---

    // バックエンド側で「勝手に」月をプラスする
    const nextMonth = calculateNextMonth(body.currentYearMonth);

    // フロントにレスポンスを返した直後に、バックグラウンドで実行
    event.waitUntil((async () => {
      try {
        console.log(`[Back-end] 利用者が読書中に、裏で勝手に ${nextMonth} 分を仕込みます...`);
        
        // 次月分のニュースを先行してAIに生成させる
        const nextMonthNews = await generateNewsLogic(body.scenarioId, nextMonth);
        
        // 【処理機能記述No.9】セーブデータとしてDBに事前格納しておく
        await stockPriceRepository.savePreGeneratedNews(body.scenarioId, nextMonth, nextMonthNews);
        
        console.log(`[Back-end] ${nextMonth} 分の仕込みが完了しました。`);
      } catch (e) {
        console.error("[Back-end Error] 裏側での先行生成に失敗:", e);
      }
    })());

    // --- 【箱詰め完了】今月のデータをフロントに送る ---
    return {
      ...APP_MESSAGES.ER003,
      data: {
        issue: body.currentYearMonth, // 今月の年月
        balance: displayBalance,       // 現在の所持金
        stock: stockData,             // DBから中継した株価
        news: newsData,               // AIから中継したニュース
        nextMonth: nextMonth          // フロントに「次はこれをリクエストしてね」と教える
      }
    };

  } catch (error) {
    // どんなエラーも基盤の盾（errorHandler）で安全に処理
    return handleApiError(error);
  }
});

/**
 * ユーティリティ：年月を1ヶ月進める（YYYY-MM形式）
 * バックエンド側で「勝手に時間を進める」ためのロジック
 */
function calculateNextMonth(ym: string): string {
  const [year, month] = ym.split('-').map(Number);
  const date = new Date(year, month, 1); // JSの特性で翌月になる
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}