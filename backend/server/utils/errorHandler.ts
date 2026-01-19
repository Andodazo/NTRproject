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