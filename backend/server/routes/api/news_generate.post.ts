// 引数を (scenarioId, currentYearMonth) の 2 つに増やします
export const generateNewsLogic = async (scenarioId: string, currentYearMonth: string) => {
  console.log(`[AI Logic] ${currentYearMonth} のニュースを生成開始...`);

  // API仕様書に基づいた返却形式のモック
  return {
    issue: currentYearMonth,
    articles: [
      {
        id: "a001",
        category: "economy",
        labelJa: "経済",
        importance: 5,
        headline: `${currentYearMonth}月のニュース見出し`,
        body: "本文データ（AIが生成する場所）",
        image: {
          slot: 1,
          contentType: "image/webp",
          base64: "...", // 重要度上位4件に付与する仕様
          alt: "イメージ画像"
        }
      }
    ],
    comment: "日本株式市場の解説コメント"
  };
};

export default defineEventHandler(async (event) => {
  const body = await readBody<{ scenarioId: string, currentYearMonth: string }>(event);
  const news = await generateNewsLogic(body.scenarioId, body.currentYearMonth);
  return { news };
});
//五十嵐が作ったものに置き換わる