import { defineEventHandler, readBody, createError } from 'h3';
import mysql from 'mysql2/promise';
import { generateNewsLogic, type NewsResponse } from './news_generate.post';

/**
 * =========================================================
 * サーバーサイド・メモリキャッシュ
 * =========================================================
 * Promise<NewsResponse | undefined> を保持します。
 * AI生成に失敗した場合は undefined を返します。
 */
const NEWS_PROMISE_CACHE = new Map<string, Promise<NewsResponse | undefined>>();

/**
 * =========================================================
 * 型定義
 * =========================================================
 */
type ActionType = "scenario.create" | "buy.init" | "buy.commit" | "result.summary";

interface OrderItem {
  industryId: number;
  shares: number;
}

interface AdvanceRequestBody {
  action: ActionType;
  scenarioId?: number;
  ym?: number | string;
  payload?: {
    initialInvestment?: number;
    startYear?: number;
    monthlySaving?: number;
    orders?: OrderItem[];
  };
}

interface PortfolioApiResponse {
  ok: boolean;
  data: {
    snapshots: { ym: string; cash: number; stockValue: number; totalAsset: number }[];
  };
}

interface SaveApiResponse {
  ok: boolean;
  data: { saved: number };
}

/**
 * =========================================================
 * メインハンドラー
 * =========================================================
 */
export default defineEventHandler(async (event) => {
  const body = await readBody<AdvanceRequestBody>(event);
  const tag = `[Advance][${body.action}]`;
  const userId = 1;

  // DB設定
  const dbConfig = {
    host: process.env.MYSQL_HOST || "db",
    port: Number(process.env.MYSQL_PORT_INTERNAL || "3306"),
    user: process.env.MYSQL_USER || "ntr",
    password: process.env.MYSQL_PASSWORD || "ntrpass",
    database: process.env.MYSQL_DATABASE || "ntr",
  };

  let conn: mysql.Connection | null = null;

  try {
    if (['scenario.create', 'buy.init', 'buy.commit', 'result.summary'].includes(body.action)) {
      conn = await mysql.createConnection(dbConfig);
    }

    switch (body.action) {
      // ---------------------------------------------------
      // 1. シナリオ作成
      // ---------------------------------------------------
      case "scenario.create": {
        const { initialInvestment, startYear, monthlySaving } = body.payload || {};
        if (!initialInvestment || !startYear || !monthlySaving) throw createError({ statusCode: 400, message: "Missing params" });

        const [rows] = await conn!.execute<any[]>('SELECT MAX(scenario_id) as maxId FROM scenario_trn');
        const nextId = Number(rows[0]?.maxId ?? 0) + 1;

        await conn!.execute(
          `INSERT INTO scenario_trn (scenario_id, user_id, years_start, initial_investment, monthly_savings_amount) VALUES (?, ?, ?, ?, ?)`,
          [nextId, userId, startYear, initialInvestment, monthlySaving] 
        );
        
        const currentYmInt = Number(startYear);
        
        // ★修正ポイント: AI生成が失敗してもシナリオ作成自体は成功させる
        console.log(tag, `Generating initial news for ${currentYmInt}...`);
        try {
          await prefetchNextNews(conn!, nextId, currentYmInt);
        } catch (e) {
          console.error(tag, "Initial news generation failed (Non-blocking):", e);
          // エラーはログに出すが、throwはしない（シナリオIDをクライアントに返すため）
        }

        return {
          scenarioId: nextId,
          currentYm: formatYmToString(currentYmInt)
        };
      }

      // ---------------------------------------------------
      // 2. プレイ画面表示 (buy.init)
      // ---------------------------------------------------
      case "buy.init": {
        if (!body.scenarioId) throw createError({ statusCode: 400, message: "Missing scenarioId" });
        
        let currentYmInt: number;
        if (body.ym) {
          currentYmInt = formatYmToInt(body.ym);
        } else {
          const [scenarios] = await conn!.execute<any[]>('SELECT years_start FROM scenario_trn WHERE scenario_id = ?', [body.scenarioId]);
          if (!scenarios.length) throw createError({ statusCode: 404, message: "Scenario not found" });
          currentYmInt = Number(scenarios[0].years_start);
        }
        
        const turnData = await buildTurnData(conn!, userId, body.scenarioId, currentYmInt);

        // 先行生成（エラーでも落とさない）
        const nextYmInt = calculateNextMonthInt(currentYmInt);
        prefetchNextNews(conn!, body.scenarioId, nextYmInt).catch(e => console.error("Prefetch Error:", e));

        return turnData;
      }

      // ---------------------------------------------------
      // 3. 購入実行 & 次へ (buy.commit)
      // ---------------------------------------------------
      case "buy.commit": {
        if (!body.scenarioId || !body.ym || !body.payload?.orders) throw createError({ statusCode: 400, message: "Missing orders" });

        const currentYmInt = formatYmToInt(body.ym);
        const orders = body.payload.orders;

        const saveRes = await $fetch<SaveApiResponse>('/api/save', {
          method: 'POST',
          body: {
            userId,
            scenarioId: body.scenarioId,
            rows: orders.map(o => ({
              years: String(currentYmInt),
              industryId: o.industryId,
              numberShares: o.shares
            }))
          }
        });
        if (!saveRes.ok) throw createError({ statusCode: 500, message: "Save failed" });

        const nextYmInt = calculateNextMonthInt(currentYmInt);
        const turnData = await buildTurnData(conn!, userId, body.scenarioId, nextYmInt);

        // 先行生成
        const afterNextYmInt = calculateNextMonthInt(nextYmInt);
        prefetchNextNews(conn!, body.scenarioId, afterNextYmInt).catch(e => console.error("Prefetch Error:", e));

        return turnData;
      }

      // ---------------------------------------------------
      // 4. 結果発表 (result.summary)
      // ---------------------------------------------------
      case "result.summary": {
        if (!body.scenarioId) throw createError({ statusCode: 400, message: "Missing scenarioId" });

        console.log(tag, "Fetching full history for result graph...");

        const portfolioRes = await $fetch<PortfolioApiResponse>('/api/portfolio', {
          method: 'GET',
          query: {
            userId,
            scenarioId: body.scenarioId,
          }
        });

        const snapshots = portfolioRes.data?.snapshots || [];

        return {
          scenarioId: body.scenarioId,
          history: snapshots,
          finalResult: snapshots[snapshots.length - 1] || null
        };
      }

      default:
        throw createError({ statusCode: 404, message: "Unknown Action" });
    }

  } catch (error: any) {
    console.error(tag, "Critical Error:", error);
    throw createError({ statusCode: 500, message: error.message || "Server Error" });
  } finally {
    if (conn) await conn.end();
  }
});

/**
 * =========================================================
 * ニュースの先行生成（プリフェッチ）ロジック
 * =========================================================
 * ★変更点: Promise内でエラーが発生しても reject せず、
 * undefined を返すようにして安全性を確保します。
 */
async function prefetchNextNews(conn: mysql.Connection, scenarioId: number, targetYmInt: number) {
  const cacheKey = `${scenarioId}-${targetYmInt}`;
  
  if (NEWS_PROMISE_CACHE.has(cacheKey)) return NEWS_PROMISE_CACHE.get(cacheKey);

  const newsPromise = (async () => {
    try {
      // 株価マスタから市場価格を取得
      const [prices] = await conn.execute<any[]>(
        `SELECT industry_id, stock_price FROM stock_price_monthly_mst WHERE years = ?`, 
        [targetYmInt]
      );
      
      const priceContext = prices.map((r: any) => ({
        industryId: r.industry_id,
        stockPrice: Number(r.stock_price)
      }));

      const targetYmStr = formatYmToString(targetYmInt);
      
      // AI生成実行
      return await generateNewsLogic(
        targetYmStr,
        8, 
        undefined, 
        Math.random() < 0.3,
        priceContext
      );
    } catch (e) {
      console.error(`[Advance] AI Generation Failed for ${cacheKey}:`, e);
      // ★ここで throw せず undefined を返すことで、
      // 呼び出し元 (await) でクラッシュするのを防ぐ
      return undefined;
    }
  })();

  NEWS_PROMISE_CACHE.set(cacheKey, newsPromise);
  return newsPromise;
}

/**
 * =========================================================
 * ターンデータ構築ロジック
 * =========================================================
 */
async function buildTurnData(conn: mysql.Connection, userId: number, scenarioId: number, ymInt: number) {
  const ymStr = formatYmToString(ymInt);

  // 1. 資産 (最新月のみ)
  const portfolioRes = await $fetch<PortfolioApiResponse>('/api/portfolio', {
    method: 'GET',
    query: { userId, scenarioId, toYm: ymInt, limitMonths: 1 }
  });
  const snapshot = portfolioRes.data?.snapshots?.[0] || { cash: 0, stockValue: 0, totalAsset: 0 };

  // 2. 株価・保有数
  const prevYmInt = calculatePrevMonthInt(ymInt);
  const [prices] = await conn.execute<any[]>(`SELECT industry_id, stock_price FROM stock_price_monthly_mst WHERE years = ?`, [ymInt]);
  const [prevPrices] = await conn.execute<any[]>(`SELECT industry_id, stock_price FROM stock_price_monthly_mst WHERE years = ?`, [prevYmInt]);
  const [holdings] = await conn.execute<any[]>(`SELECT industry_id, number_shares FROM user_log_trn WHERE user_id = ? AND scenario_id = ? AND years = ?`, [userId, scenarioId, prevYmInt]);

  const priceMap = new Map<number, number>();
  prices.forEach((r:any) => priceMap.set(r.industry_id, Number(r.stock_price)));
  const prevPriceMap = new Map<number, number>();
  prevPrices.forEach((r:any) => prevPriceMap.set(r.industry_id, Number(r.stock_price)));
  const holdingMap = new Map<number, number>();
  holdings.forEach((r:any) => holdingMap.set(r.industry_id, Number(r.number_shares)));

  const industries = [];
  const targetIds = [2, 3, 4, 5, 6]; 
  const names: Record<number, string> = { 2: "製造", 3: "金融", 4: "IT・通信", 5: "サービス", 6: "エネルギー" };

  for (const id of targetIds) {
    const price = priceMap.get(id) || 100;
    const prev = prevPriceMap.get(id) || price;
    const shares = holdingMap.get(id) || 0;
    industries.push({
      industryId: id,
      industryName: names[id] || `Industry ${id}`,
      currentPrice: price,
      changeRate: prev === 0 ? 1 : Number((price / prev).toFixed(2)),
      holdings: shares,
      series: [prev, price]
    });
  }

  // 3. ニュース (キャッシュ利用)
  let news: NewsResponse | undefined;
  const cacheKey = `${scenarioId}-${ymInt}`;

  try {
    if (NEWS_PROMISE_CACHE.has(cacheKey)) {
      console.log(`[Advance] 🟢 Cache HIT for ${cacheKey}`);
      // ここで await しても、prefetchNextNews が catch しているので throw しない
      news = await NEWS_PROMISE_CACHE.get(cacheKey);
    } else {
      console.log(`[Advance] 🟡 Cache MISS for ${cacheKey}`);
      // キャッシュがない場合（初回など）、ここで直接生成を試みる
      // ここも try-catch で囲われているため安全
      const priceContext = industries.map(i => ({ industryId: i.industryId, stockPrice: i.currentPrice }));
      news = await generateNewsLogic(ymStr, 8, undefined, Math.random() < 0.3, priceContext);
      NEWS_PROMISE_CACHE.set(cacheKey, Promise.resolve(news));
    }
  } catch (e) {
    // 万が一 generateNewsLogic が直接呼ばれて失敗した場合の安全策
    console.error(`[Advance] ❌ News generation FAILED for ${cacheKey}.`, e);
    news = undefined; // モックは使わず、undefinedとする
  }

  return {
    scenarioId,
    ym: ymStr,
    totalAssets: snapshot.totalAsset, 
    cash: snapshot.cash,             
    industries,
    news
  };
}

// --- Util ---
function formatYmToString(ym: number): string {
  const y = Math.floor(ym / 100);
  const m = String(ym % 100).padStart(2, '0');
  return `${y}-${m}`;
}

function formatYmToInt(ym: string | number): number {
  if (typeof ym === 'number') return ym;
  return Number(ym.replace(/-/g, ''));
}

function calculateNextMonthInt(ym: number): number {
  const y = Math.floor(ym / 100);
  const m = ym % 100;
  return m >= 12 ? (y + 1) * 100 + 1 : ym + 1;
}

function calculatePrevMonthInt(ym: number): number {
  const y = Math.floor(ym / 100);
  const m = ym % 100;
  return m <= 1 ? (y - 1) * 100 + 12 : ym - 1;
}