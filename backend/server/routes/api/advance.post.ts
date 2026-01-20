import { stockPriceRepository } from '../../repositories/stockPriceRepository'
import { generateNewsLogic } from './news_generate.post'
import { handleApiError } from '../../utils/errorHandler'
import { BusinessError } from '../../utils/BusinessError'
import { APP_MESSAGES } from '../../utils/messages'

/**
 * 月次進行API
 * 役割：
 * 1. 【表】指定年月のニュース(メモリ)と株価・資産(DB)を収集してフロントへ返す。
 * 2. 【裏】バックエンド側で勝手に「次月」を算出し、AIにニュースを先行生成させてメモリに保持する。
 */
export default defineEventHandler(async (event) => {
  try {
    // 1. フロントから「表示したい年月」と「初期金額（初回のみ）」を取得
    const body = await readBody<{ 
      scenarioId: string; 
      currentYearMonth: string; 
      initialBalance?: number; 
    }>(event);

    // バリデーション：必須項目チェック
    if (!body?.scenarioId || !body?.currentYearMonth) {
      throw new BusinessError(APP_MESSAGES.ER004);
    }

    // --- 【表の仕事：今月のパッケージ作成】 ---

    // A. ニュースデータの取得（仲介）
    // まずメモリ(newsCache)を確認し、なければAI(generateNewsLogic)に依頼
    let newsData = await stockPriceRepository.getCachedNews(body.scenarioId, body.currentYearMonth);
    if (!newsData) {
      console.log(`[Base] メモリに未生成のためAIで作成します: ${body.currentYearMonth}`);
      newsData = await generateNewsLogic(body.scenarioId, body.currentYearMonth);
    }

    // B. 資産・株価データの取得（DB連携）
    let userStatus;
    if (body.initialBalance !== undefined) {
      // 【初回プレイ】フロントからの設定金額をDBの初期状態として登録
      userStatus = await stockPriceRepository.initializeUserAccount(body.scenarioId, body.initialBalance, body.currentYearMonth);
    } else {
      // 【2回目以降】DBから最新の金額・資産状況を取得（記述書Step 3〜7の計算結果）
      userStatus = await stockPriceRepository.getUserStatus(body.scenarioId);
    }

    // DBから最新の株価リストを取得（記述書Step 5）
    const stockData = await stockPriceRepository.getLatestStockPrice(body.scenarioId);

    // --- 【裏の仕事：次月の「勝手な」先行準備】 ---
    
    // バックエンド側で時間を1ヶ月進める
    const nextMonth = calculateNextMonth(body.currentYearMonth);

    // event.waitUntil: フロントへの返却を優先し、重いAI処理は「居残り」で行う
    event.waitUntil((async () => {
      try {
        // 次月分がメモリにまだない場合だけ、裏でAI生成して「保持」しておく
        const existingNextNews = await stockPriceRepository.getCachedNews(body.scenarioId, nextMonth);
        if (!existingNextNews) {
          console.log(`[Back-end] 次月(${nextMonth})のニュースを先行生成してメモリに保持します...`);
          const nextNews = await generateNewsLogic(body.scenarioId, nextMonth);
          // DBではなくバックエンドの変数(newsCache)に保管
          await stockPriceRepository.savePreGeneratedNews(body.scenarioId, nextMonth, nextNews);
        }
      } catch (e) {
        console.error("[Back-end Error] 次月の予約生成に失敗しました:", e);
      }
    })());

    // --- 【箱詰め完了】全ての情報を統合してフロントへ返却 ---
    return {
      ...APP_MESSAGES.ER003, // 成功メッセージ
      data: {
        issue: body.currentYearMonth,
        balance: userStatus.balance, // DBから取得した最新の所持金
        stock: stockData,             // DBから取得した業界別株価
        news: newsData,               // メモリから取得した新聞記事
        nextMonth: nextMonth          // フロントに「次はこれ」とリクエスト先を教える
      }
    };

  } catch (error) {
    // どんなエラーも共通ハンドラーで安全にフロントへ通知
    return handleApiError(error);
  }
});

/**
 * ユーティリティ：年月を1ヶ月進める（YYYY-MM形式）
 * バックエンド側で勝手に時間を進める司令塔の核
 */
function calculateNextMonth(ym: string): string {
  const [year, month] = ym.split('-').map(Number);
  const date = new Date(year, month, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}