import { APP_MESSAGES } from './messages'
import { BusinessError } from './BusinessError'

/**
 * 全てのAPIエラーを集約して処理するハンドラー
 * フロントエンドに返すJSONの形を整える役割
 */
export const handleApiError = (error: any) => {
  // 1. 自分で投げた「BusinessError（業務エラー）」の場合
  if (error instanceof BusinessError) {
    console.warn(`[Business Error] ${error.messageCode}: ${error.message}`);
    return {
      id: error.messageCode,
      level: 'warn',
      message: error.message,
      data: null
    };
  }

  // 2. それ以外の予期せぬバグ（システムエラー）の場合
  console.error('[System Error]', error);
  return {
    ...APP_MESSAGES.ER010, // 「不明なエラーが発生しました」
    data: null
  };
}

//役割: try-catch で捕まえたエラーを、**「利用者にどう見せるか」**最終判断を下します。

//特徴:

//BusinessError が来た場合は、中身のメッセージをそのままフロントへ返します。

//それ以外の「未知のバグ（DB接続エラー等）」が来た場合は、中身を隠して ER010（不明なエラー）にすり替えます。