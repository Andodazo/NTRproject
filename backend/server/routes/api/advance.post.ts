import { defineEventHandler, readBody } from 'h3';
import { generateNewsLogic, type NewsResponse } from './news_generate.post';
import { BusinessError } from '../../utils/BusinessError';
import { handleApiError } from '../../utils/errorHandler';
import { APP_MESSAGES } from '../../utils/messages';

/**
 * =========================================================
 * 1. サーバーサイド・メモリキャッシュ
 * ---------------------------------------------------------
 * 生成したニュースを一時的にサーバーのメモリに保存します。
 * 目的:
 * 1. ユーザーが同じ月をリロードした時に、AIを再実行させない（節約・高速化）
 * 2. "次へ"を押す前に裏で作っておいた「先行生成ニュース」を取り出すため
 * =========================================================
 */
const newsMemoryCache = new Map<string, NewsResponse>();

/**
 * =========================================================
 * 2. 型定義 (データのカタチ)
 * =========================================================
 */

// フロントエンドから送られてくるデータの形
interface AdvanceBody {
  userId: number;
  scenarioId: number;
  currentYearMonth: number;
  
  // 【保存用】「次へ」が押された時だけ送られてくる、今の保有株リスト
  saveRows?: { industryId: number; numberShares: number }[];
  
  // 【初回用】ゲーム開始時だけ送られてくる初期設定
  initialInvestment?: number;
  monthlySavings?: number;
}

// save.post.ts (DB保存API) に送るデータの形
interface SaveApiBody {
  userId: number;
  scenarioId: number;
  // DB保存APIは "配列" ではなく "{ rows: [...] }" という形を要求するため
  rows: {
    years: string;
    industryId: number;
    numberShares: number;
  }[];
}

// portfolio.get.ts (データ取得API) から返ってくる形
interface PortfolioApiResponse {
  ok: boolean;
  data?: {
    // ポートフォリオAPIが返してくれる（はずの）株価リスト
    prices?: { industryId: number; stockPrice: number }[];
  };
}

/**
 * =========================================================
 * 3. メイン司令塔 (Main Handler)
 * ---------------------------------------------------------
 * ここには「計算ロジック」も「SQL」も書きません。
 * 他のAPIを呼び出して結果をまとめ、AIに渡し、フロントに返すだけです。
 * =========================================================
 */
export default defineEventHandler(async (event) => {
  const requestId = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const tag = `[Advance][${requestId}]`;

  try {
    // --- Step 1: リクエスト受信 ---
    // フロントエンドから送られた情報を受け取ります
    const body = await readBody<AdvanceBody>(event);

    console.log(tag, "Processing...", { userId: body.userId, ym: body.currentYearMonth });

    // 必須項目のチェック (IDなどが無ければ門前払い)
    if (!body || !body.userId || !body.scenarioId || !body.currentYearMonth) {
      throw new BusinessError(APP_MESSAGES.ER004);
    }

    // キャッシュを検索するためのキー (例: "100-202601")
    const cacheKey = `${body.scenarioId}-${body.currentYearMonth}`;


    // --- Step 2: DBへの保存処理 (Save API連携) ---
    // フロントから saveRows (保有株リスト) が届いている場合 = 「次へ」が押された時
    if (body.saveRows && body.saveRows.length > 0) {
      console.log(tag, "Calling Save API (Saving user data)...");
      
      // 【重要】データ形式の変換
      // フロントは「配列」で送ってきますが、save API は「オブジェクト」を求めています。
      // ここで変換してあげます。
      const savePayload: SaveApiBody = {
        userId: body.userId,
        scenarioId: body.scenarioId,
        rows: body.saveRows.map(r => ({
          years: String(body.currentYearMonth),
          industryId: r.industryId,
          numberShares: r.numberShares
        }))
      };

      try {
        // 内部的に API (/api/save) を呼び出す
        const saveRes = await $fetch('/api/save', {
          method: 'POST',
          body: savePayload
        }) as any;

        if (!saveRes.ok) throw new Error("Save Failed");
        console.log(tag, "Save API Success");

      } catch (e: any) {
        console.error(tag, "Save Call Error", e);
        // 保存失敗はユーザーに伝えるべきなのでエラーを投げます
        throw new BusinessError(APP_MESSAGES.ER005);
      }
    }


    // --- Step 3: 株価データの取得 (Portfolio API連携) ---
    // AIにニュースを書かせるためには「今の株価」が必要です。
    // DBを直接見に行かず、portfolio API に「今のデータをちょうだい」と頼みます。
    let currentPrices: { industryId: number; stockPrice: number }[] = [];

    try {
      console.log(tag, "Calling Portfolio API (Fetching prices)...");
      
      const pfRes = await $fetch('/api/portfolio', {
        method: 'GET',
        query: {
          userId: body.userId,
          scenarioId: body.scenarioId,
          fromYm: body.currentYearMonth, // 今月分だけ指定
          toYm: body.currentYearMonth
        }
      }) as PortfolioApiResponse;

      // APIから株価リストが返ってきたら確保
      if (pfRes.ok && pfRes.data?.prices) {
        currentPrices = pfRes.data.prices;
      } else {
        console.warn(tag, "Portfolio API did not return prices array (Using empty)");
      }
    } catch (e) {
      // 取得に失敗しても、ニュース生成自体は止めない（空のデータで動かす）
      console.warn(tag, "Portfolio API Call Error", e);
    }


    // --- Step 4: AIニュース生成 (Gemini 2.5 Flash) ---
    // まず「すでに作ってあるか（キャッシュ）」を確認します
    let newsData: NewsResponse | null = newsMemoryCache.get(cacheKey) || null;

    if (!newsData) {
      // キャッシュになければ、AIに新規作成を依頼
      console.log(tag, "AI Generating News...");
      const dateStr = formatIntToDateStr(body.currentYearMonth);
      
      // ここで整形した株価リスト(currentPrices)をAIに渡します
      newsData = await generateNewsLogic(dateStr, 8, [], Math.random() < 0.4, currentPrices);
      
      // できたニュースをメモリに保存（次回用）
      newsMemoryCache.set(cacheKey, newsData);
    } else {
      console.log(tag, "Memory Cache Hit (Using pre-generated news)");
    }


    // --- Step 5: 先行生成 (バックグラウンド処理) ---
    // ユーザーへのレスポンスを遅らせないため、非同期（waitUntil）で行います。
    // 「ユーザーが今月の記事を読んでいる間に、来月分の記事を裏で作っておく」処理です。
    const nextMonth = calculateNextMonthInt(body.currentYearMonth);
    const nextCacheKey = `${body.scenarioId}-${nextMonth}`;
    
    event.waitUntil((async () => {
      // 来月分がまだメモリになければ作る
      if (!newsMemoryCache.has(nextCacheKey)) {
        try {
          const nextDateStr = formatIntToDateStr(nextMonth);
          // 今月の株価をベースに、来月のニュースを仮生成
          const nextNews = await generateNewsLogic(nextDateStr, 8, [], Math.random() < 0.4, currentPrices);
          
          newsMemoryCache.set(nextCacheKey, nextNews);
          console.log(tag, `Pre-gen Success: ${nextMonth}`);
        } catch (e) {
          console.warn(tag, "Pre-gen Failed (Ignored)");
        }
      }
    })());


    // --- Step 6: レスポンス返却 ---
    // フロントエンドが使いやすい形にまとめて返します。
    // ★ご要望通り、株価(prices)はシンプルな「配列」で返します。
    return {
      ...APP_MESSAGES.ER003, // 「成功」メッセージ
      ok: true,
      data: {
        issue: body.currentYearMonth, // 今の年月
        nextMonth: nextMonth,         // 次の年月
        prices: currentPrices,        // 株価リスト [ {id, price}, ... ]
        news: newsData                // AIニュース記事
      }
    };

  } catch (error: any) {
    // エラーが起きたら共通ハンドラーに投げる
    return handleApiError(error);
  }
});

/**
 * ------------------------------------------
 * 補助関数 (日付計算など)
 * ------------------------------------------
 */

// 年月を1ヶ月進める関数 (202512 -> 202601)
function calculateNextMonthInt(ym: number): number {
  const year = Math.floor(ym / 100);
  const month = ym % 100;
  return month >= 12 ? (year + 1) * 100 + 1 : ym + 1;
}

// 数値を日付文字列に変換する関数 (202601 -> "2026-01-01")
function formatIntToDateStr(ym: number): string {
  const y = Math.floor(ym / 100);
  const m = String(ym % 100).padStart(2, '0');
  return `${y}-${m}-01`;
}