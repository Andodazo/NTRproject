// server/routes/api/news_generate.post.ts

// 他のファイルから呼び出せるように「関数」として export する
export const generateNewsLogic = async (scenarioId: string) => {
  // ここに本来のAI生成ロジックを書く（DB担当やAI担当がここを編集する）
  console.log(`[Logic] シナリオ ${scenarioId} のニュースを生成中...`);
  return `シナリオ ${scenarioId} のニュース：裏で生成されました。`;
};

// APIエンドポイントとしての定義
export default defineEventHandler(async (event) => {
  const body = await readBody<{ scenarioId: string }>(event);
  
  // 上で定義した関数を呼び出す
  const news = await generateNewsLogic(body.scenarioId);
  
  return { news };
});
//五十嵐が作ったものに置き換わる