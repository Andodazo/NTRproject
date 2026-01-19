import { APP_MESSAGES } from './messages'
import { BusinessError } from './BusinessError'

export const handleApiError = (error: any) => {
  // サーバー側のログ（裏側）には詳細を残す
  console.error('--- [Backend Detail Log] ---');
  console.error(error);

  // フロント（表側）に返す内容を判定
  if (error instanceof BusinessError || error.name === 'BusinessError') {
    return error.appMessage;
  }

  // それ以外は仕様書に基づき、詳細を隠して「想定外のエラー」を返す
  return APP_MESSAGES.ER010;
};

//役割: try-catch で捕まえたエラーを、**「利用者にどう見せるか」**最終判断を下します。

//特徴:

//BusinessError が来た場合は、中身のメッセージをそのままフロントへ返します。

//それ以外の「未知のバグ（DB接続エラー等）」が来た場合は、中身を隠して ER010（不明なエラー）にすり替えます。