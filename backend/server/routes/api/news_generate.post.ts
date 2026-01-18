export default defineEventHandler(async (event) => {
  const body = await readBody(event);
  // 共通ロジックを呼ぶだけ
  const news = await aiLogic.generateNews(body.scenarioId);
  return { news };
});
//五十嵐が作ったものに置き換わる