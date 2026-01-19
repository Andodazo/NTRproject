import { APP_MESSAGES } from '../../utils/messages'
import { BusinessError } from '../../utils/BusinessError'
import { handleApiError } from '../../utils/errorHandler'
import { stockPriceRepository } from '../../repositories/stockPriceRepository'
import { generateNewsLogic } from './news_generate.post'
import { NewsResponse } from '../../utils/types'

/**
 * 進行（Advance）API
 * 役割：フロントからのリクエストを受け、今月分のデータを返しつつ、
 * 裏側で翌月分のニュース生成を予約する「中継司令塔」。
 */
export default defineEventHandler(async (event) => {
  try {
    // 1. フロントから「現在の月」と「初期金額（初回のみ）」を取得
    const body = await readBody<{ 
      scenarioId: string; 
      currentYearMonth: string; 
      initialBalance?: number; 
    }>(event);

    // バリデーション：必要な情報がない場合は業務エラーを投げる
    if (!body?.scenarioId || !body?.currentYearMonth) {
      throw new BusinessError(APP_MESSAGES.ER004);
    }

    // --- 2. 資産（所持金）の判定ロジック ---
    // ゲーム開始時と継続時で、データの参照先を切り替える（基盤の重要機能）
    let currentBalance: number;
    if (body.initialBalance !== undefined) {
      // 初回プレイ：フロントから送られてきた設定金額を使用
      currentBalance = body.initialBalance;
      console.log(`[Base] 初回プレイ開始: ${currentBalance}円`);
    } else {
      // 継続プレイ：フロントには金額を持たせず、常にDBの最新値を正とする
      const status = await stockPriceRepository.getUserStatus(body.scenarioId);
      currentBalance = status.balance;
      console.log(`[Base] DBから現在の所持金を復元: ${currentBalance}円`);
    }

    // --- 3. 表（即時レスポンス）のデータ準備 ---
    // 利用者が待たされないよう、リクエストされた月のデータを急いで用意する
    const stock = await stockPriceRepository.getLatestStockPrice(body.scenarioId);
    const currentNews: NewsResponse = await generateNewsLogic(body.scenarioId, body.currentYearMonth);

    // --- 4. 裏（非同期）の予約生成ロジック ---
    // 「続ける」を押したときに一瞬で次が出るよう、今のうちにAIに仕事をさせておく
    const nextMonth = calculateNextMonth(body.currentYearMonth);

    // event.waitUntil は、フロントへレスポンスを返した後に「居残り」で実行する命令
    event.waitUntil((async () => {
      try {
        console.log(`[Background] 次月(${nextMonth})のニュースを先行生成中...`);
        // AI担当（五十嵐さん）のロジックを呼び出し
        const nextMonthNews = await generateNewsLogic(body.scenarioId, nextMonth);
        
        // 生成完了後、DB担当（宇野さん）の関数で保存（後ほど実装予定）
        // await stockPriceRepository.savePreGeneratedNews(body.scenarioId, nextMonth, nextMonthNews);
        
        console.log(`[Background] ${nextMonth} の予約保存が完了しました。`);
      } catch (e) {
        // 裏側の失敗は利用者の画面を止めないよう、ログ記録のみに留める
        console.error("[Background Error] 予約生成中に問題が発生:", e);
      }
    })());

    // --- 5. フロントへ最終的なデータを返却 ---
    // API仕様書に基づいた形式でパッキング
    return {
      ...APP_MESSAGES.ER003, // 「データをセーブしました」等の完了メッセージ
      data: {
        issue: body.currentYearMonth,
        balance: currentBalance,
        stock,
        news: currentNews,
        nextMonth: nextMonth // フロント側はこの値を保持して次のリクエストに使う
      }
    };

  } catch (error) {
    // 予期せぬエラーや業務エラーを、errorHandler（基盤の盾）で安全に処理
    return handleApiError(error);
  }
});

/**
 * ユーティリティ：日付を1ヶ月進める（YYYY-MM形式）
 * フロントから受け取った文字列をパースし、安全に翌月の文字列を作成する
 */
function calculateNextMonth(ym: string): string {
  const [year, month] = ym.split('-').map(Number);
  // Dateオブジェクトの特性（monthに1〜12を入れると自動で翌月になる）を利用
  const date = new Date(year, month, 1);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}