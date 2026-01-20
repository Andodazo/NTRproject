import { NewsResponse } from '../../utils/types';

/**
 * AIによるニュース記事生成ロジック
 * @param scenarioId シナリオID
 * @param month 年月（数値型：202601など）
 */
export const generateNewsLogic = async (scenarioId: string, month: number): Promise<NewsResponse> => {
  // --- 【ここにAIのサンプルを実装します】 ---
  // 例: OpenAIやGeminiのAPIを叩いて、monthに応じた記事を生成する処理
  
  console.log(`[AI部] ${month} 分の記事を作成中...`);

  // 現在は合流前のテスト用に、ダミーの新聞データを返却します
  return {
    issue: month.toString(), // フロント表示用に文字列へ変換
    articles: [
      {
        id: "A001",
        category: "ECONOMY",
        labelJa: "経済",
        importance: 5,
        headline: `${month}の景気動向について`,
        body: "AIが生成した経済ニュースの本文がここに入ります。"
      }
    ],
    comment: "市場は安定した動きを見せています。"
  };
};

// APIとして直接呼ばれた場合の処理
export default defineEventHandler(async (event) => {
  const body = await readBody<{ scenarioId: string; currentYearMonth: number }>(event);
  return await generateNewsLogic(body.scenarioId, body.currentYearMonth);
});