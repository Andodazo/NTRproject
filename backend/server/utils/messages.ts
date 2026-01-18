export const APP_MESSAGES = {
  // 正常終了・通知
  ER003: { id: 'ER003', level: 'Info', message: 'データをセーブしました。' },
  ER005: { id: 'ER005', level: 'Error', message: 'セーブに失敗しました。' },
  ER016: { id: 'ER016', level: 'Info', message: 'セーブデータが見つかりません。' },

  // 業務ロジックエラー（仲介役が判定するもの）
  ER004: { id: 'ER004', level: 'Error', message: '無効な操作です。' },
  ER006: { id: 'ER006', level: 'Error', message: 'データの取得に失敗しました。' },
  ER009: { id: 'ER009', level: 'Error', message: '資金が不足しています。' },
  ER011: { id: 'ER011', level: 'Error', message: '保有数量を超える売却はできません。' },
  ER014: { id: 'ER014', level: 'Error', message: '株価データが存在しません。' },

  // システム・AI連携エラー（他人のコードを監視するもの）
  ER010: { id: 'ER010', level: 'Critical', message: '想定外のエラーが発生しました。' },
  ER012: { id: 'ER012', level: 'Warning', message: 'ニュースの生成に失敗しました。' },
  ER013: { id: 'ER013', level: 'Error', message: 'ニュースの形式が不正です。' },
  ER017: { id: 'ER017', level: 'Warning', message: '先読みニュースの生成に失敗しました。' },
} as const;

// 1. メッセージIDの型 ("ER003" | "ER004" ...)
export type MessageId = keyof typeof APP_MESSAGES;

// 2. メッセージオブジェクトの型 (これが必要です！)
export type AppMessage = typeof APP_MESSAGES[MessageId];