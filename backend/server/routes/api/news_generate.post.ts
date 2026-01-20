// server/api/news_generate.post.ts
import { GoogleGenerativeAI } from '@google/generative-ai'
import { defineEventHandler, readBody } from 'h3'

/**
 * 【AI生成ロジック】
 * 役割：Gemini APIを叩き、指定年月の「ニュース記事」「画像」「市場解説」を生成する
 */
export const generateNewsLogic = async (scenarioId: string, month: number) => {
  // Nuxt 3のサーバーサイドでは自動インポートされるため、直接呼び出し可能
  const config = useRuntimeConfig()
  
  // 1. Geminiの初期化（serverapiask.post.ts の成功パターンを採用）
  const genAI = new GoogleGenerativeAI(config.geminiApiKey)
  const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' })

  // 2. 日付の変換（AIが理解しやすいよう 202601 を "2026年1月" にする）
  const dateStr = `${Math.floor(month / 100)}年${month % 100}月`;

  // 3. フェイクニュース判定（仕様書に基づき、バック側でランダムに決定）
  const isFakeMode = Math.random() < 0.3; // 3割の確率でフェイクが含まれる回にする

  // 4. AIへの命令（プロンプト）の作成
  const prompt = `
    あなたは経済新聞の記者です。${dateStr} 時点の情勢に基づいたニュース記事を8件作成してください。

    【特別な指示】
    - ${isFakeMode ? '今回は「フェイクニュース」を2件ほど混ぜてください。' : '全て事実に即した内容で作成してください。'}
    - 重要度(importance)を1〜5で設定してください。
    - 重要度が高い上位4件には、記事の内容を象徴する画像のBase64データを image.base64 に含めてください。
    - 出力は必ず以下のJSON形式のみとし、挨拶や解説は一切不要です。

    {
      "issue": "${month}",
      "articles": [
        {
          "id": "a001",
          "category": "economy",
          "labelJa": "経済",
          "importance": 5,
          "headline": "記事の見出し",
          "body": "記事の本文（200文字程度）",
          "image": { "contentType": "image/webp", "base64": "Base64文字列" }
        }
      ],
      "comment": "今月の市場概況の要約コメント"
    }
  `;

  try {
    // 5. AIに送信
    const result = await model.generateContent(prompt);
    const text = result.response.text().trim();
    
    // 6. JSONの抽出（AIが余計な文字を返しても大丈夫なように抽出）
    const jsonStr = text.substring(text.indexOf('{'), text.lastIndexOf('}') + 1);
    return JSON.parse(jsonStr);

  } catch (err) {
    console.error('Gemini生成エラー:', err);
    // エラー時にゲームが止まらないよう、最低限のダミーデータを返す
    return {
      issue: month.toString(),
      articles: [{ id: "e001", category: "economy", labelJa: "経済", importance: 3, headline: "情報収集中", body: "ニュースデータを読み込んでいます。" }],
      comment: "市場は静観しています。"
    };
  }
}

// 標準のAPIハンドラー
export default defineEventHandler(async (event) => {
  const body = await readBody(event);
  return await generateNewsLogic(body.scenarioId, body.currentYearMonth);
});