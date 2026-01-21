import mysql from "mysql2/promise";
import { defineEventHandler, readBody, createError, type H3Event } from 'h3'
import { generateNewsLogic, type NewsResponse } from './news_generate.post'

/**
 * ==========================================
 * 1. ニュース保持用キャッシュ (インメモリ)
 * ------------------------------------------
 * DBにはニュースを保存せず、サーバーメモリ上で一時保管します。
 * キー: "scenarioId-yearMonth" (例: "101-202601")
 * 目的: DB負荷の軽減と、同じ月の再アクセス時の高速化
 * ==========================================
 */
const newsMemoryCache = new Map<string, NewsResponse>();

/**
 * ==========================================
 * 2. DB接続設定
 * ------------------------------------------
 * ポートフォリオ取得API (portfolio.get.ts) と同じ環境変数を使用し、
 * 接続先を一元管理します。
 * ==========================================
 */
const dbConfig = {
  host: process.env.MYSQL_HOST || "db",
  port: Number(process.env.MYSQL_PORT_INTERNAL || "3306"),
  user: process.env.MYSQL_USER || "ntr",
  password: process.env.MYSQL_PASSWORD || "ntrpass",
  database: process.env.MYSQL_DATABASE || "ntr",
};

/**
 * 【メイン司令塔：Advance API】
 * * 役割：
 * 1. フロントからの「次へ」リクエストを受け取る
 * 2. DBから最新の資産状況（現金・保有株）を計算する
 * 3. Gemini 2.5 Flash を使って、その時点の株価に連動したニュースを生成する
 * 4. ユーザー体験向上のため、次の月のニュースを裏側で先行作成しておく
 */
export default defineEventHandler(async (event: H3Event) => {
  const startTime = Date.now();
  let conn: mysql.Connection | null = null;

  try {
    // --- 1. リクエスト受信 & バリデーション ---
    const body = await readBody<{
      userId: number;       // ユーザーID (DB照会用)
      scenarioId: number;   // シナリオID (ゲームセッション特定用)
      currentYearMonth: number; // 現在の年月 (YYYYMM形式)
    }>(event);

    if (!body || !body.userId || !body.scenarioId) {
      throw createError({ statusCode: 400, message: '必要な情報(userId/scenarioId)が不足しています。' });
    }

    const cacheKey = `${body.scenarioId}-${body.currentYearMonth}`;
    console.log(`\n🚀 [Advance] 開始: User=${body.userId} / Scenario=${body.scenarioId} / ${body.currentYearMonth}`);

    // --- 2. DB接続開始 ---
    // ここで接続を確立し、後続の処理でデータを読み込みます
    conn = await mysql.createConnection(dbConfig);

    // --- 3. 資産計算ロジック (portfolio.get.ts の仕様を完全再現) ---
    
    // 3-1. まず、シナリオの基本設定（初期投資額、毎月の積立額）を取得
    const [scenarioRows] = await conn.execute<any[]>(
      `SELECT years_start, initial_investment, monthly_savings_amount FROM scenario_trn WHERE user_id = ? AND scenario_id = ?`,
      [body.userId, body.scenarioId]
    );

    if (!scenarioRows.length) throw createError({ statusCode: 404, message: '指定されたシナリオが見つかりません' });
    
    const scenario = scenarioRows[0];
    const initialInvestment = Number(scenario.initial_investment);
    const monthlySavings = Number(scenario.monthly_savings_amount);
    const yearsStart = String(scenario.years_start);

    // 3-2. ゲーム開始時から現在までの「株価推移」と「ユーザーの取引履歴」を全て取得
    // これらを積み上げて計算することで、現在の正確な資産を導き出します
    const [rows] = await conn.execute<any[]>(
      `SELECT p.industry_id, p.stock_price, h.number_shares, p.years
       FROM stock_price_monthly_mst p
       LEFT JOIN user_log_trn h ON h.user_id = ? AND h.scenario_id = ? AND h.years = p.years AND h.industry_id = p.industry_id
       WHERE p.years BETWEEN ? AND ? AND p.industry_id <> 1
       ORDER BY p.years ASC, p.industry_id ASC`,
      [body.userId, body.scenarioId, yearsStart, body.currentYearMonth]
    );

    // 3-3. 月ごとの資産推移をシミュレーション計算
    let cash = initialInvestment;
    const prevShares = new Map<number, number>();
    let currentPrices: any[] = []; // AIに「今の株価」を教えるためのリスト

    // 年月(YYYYMM)のリストを作成してループ処理
    const yms = [...new Set(rows.map(r => String(r.years)))].sort();
    
    for (const ym of yms) {
      cash += monthlySavings; // 毎月の積立を実行
      
      const monthRows = rows.filter(r => String(r.years) === ym);
      
      for (const r of monthRows) {
        const industryId = Number(r.industry_id);
        const price = Number(r.stock_price);
        
        // 保有株数の変化を確認 (nullなら前月のまま、値があればその月に取引があった)
        const cur = r.number_shares == null ? (prevShares.get(industryId) ?? 0) : Number(r.number_shares);
        
        // 株数の差分 × 株価 ＝ 現金の増減 (買った分だけ減り、売った分だけ増える)
        const delta = cur - (prevShares.get(industryId) ?? 0);
        cash -= delta * price;
        
        // 次のループのために保有数を更新
        prevShares.set(industryId, cur);

        // 今処理しているのが「現在の年月」なら、その株価を保存しておく (AI用)
        if (Number(ym) === body.currentYearMonth) {
          currentPrices.push({ industryId, stockPrice: price });
        }
      }
    }

    // --- 4. ニュース生成 & 取得 (Gemini 2.5 Flash) ---
    // まずメモリキャッシュを確認。なければAIで新規生成します。
    let newsData: NewsResponse | null = newsMemoryCache.get(cacheKey) || null;
    
    if (newsData) {
      console.log(`✅ [Memory] キャッシュヒット: 保持済みのニュースを使用`);
    } else {
      console.log(`🤖 [AI] キャッシュなし: Gemini 2.5 Flash で新規生成中...`);
      const dateStr = formatIntToDateStr(body.currentYearMonth);
      
      // ここで計算済みの currentPrices (最新株価) を渡すのがポイント！
      // これにより、ニュースの内容とグラフの動きが矛盾しなくなります。
      newsData = await generateNewsLogic(dateStr, 8, [], Math.random() < 0.4, currentPrices);
      
      // 生成結果をメモリに保存
      newsMemoryCache.set(cacheKey, newsData);
    }

    // --- 5. 先行生成ロジック (バックグラウンド処理) ---
    // ユーザーへのレスポンスをブロックしないよう、非同期で「来月分」を準備します。
    const nextMonth = calculateNextMonthInt(body.currentYearMonth);
    const nextCacheKey = `${body.scenarioId}-${nextMonth}`;

    event.waitUntil((async () => {
      // まだメモリになければ実行
      if (!newsMemoryCache.has(nextCacheKey)) {
        try {
          const nextDateStr = formatIntToDateStr(nextMonth);
          // 来月分も「現在の株価」をベースに予想記事を書かせる
          const nextNews = await generateNewsLogic(nextDateStr, 8, [], Math.random() < 0.4, currentPrices);
          
          newsMemoryCache.set(nextCacheKey, nextNews);
          console.log(`💡 [Advance] 先行生成完了: 来月(${nextMonth})分のニュースを確保`);
        } catch (e) {
          console.error("⚠️ 先行生成エラー:", e);
        }
      }
    })());

    // --- 6. クライアントへのレスポンス ---
    console.log(`✅ [Advance] 処理完了: ${Date.now() - startTime}ms`);
    
    return { 
      ok: true, 
      data: { 
        issue: body.currentYearMonth,
        balance: Math.round(cash), // 計算結果の現金残高 (整数)
        prices: currentPrices,     // 最新の株価リスト
        news: newsData,            // AIニュースデータ
        nextMonth: nextMonth       // 次のターンの年月
      } 
    };

  } catch (error: any) {
    console.error(`❌ [Advance Error]:`, error.message);
    return { ok: false, message: error.message || '予期せぬエラーが発生しました' };
  } finally {
    // DB接続は必ず閉じる (リソースリーク防止)
    if (conn) await conn.end();
  }
});

/**
 * ------------------------------------------
 * 補助関数セクション
 * ------------------------------------------
 */

// 年月を1ヶ月進める (例: 202512 -> 202601)
function calculateNextMonthInt(ym: number): number {
  const year = Math.floor(ym / 100);
  const month = ym % 100;
  return month >= 12 ? (year + 1) * 100 + 1 : ym + 1;
}

// 数値の年月を "YYYY-MM-DD" 形式に変換 (AIプロンプト用)
function formatIntToDateStr(ym: number): string {
  const y = Math.floor(ym / 100);
  const m = String(ym % 100).padStart(2, '0');
  return `${y}-${m}-01`;
}