/**
 * 業務エラー専用のクラス
 * messageCode（ER001など）を保持できるように拡張
 */
export class BusinessError extends Error {
  public readonly messageCode: string;

  constructor(messageData: { id: string; message: string }) {
    super(messageData.message);
    this.messageCode = messageData.id;
    
    // TypeScriptの継承におけるお作法（instanceofを正しく動作させるため）
    Object.setPrototypeOf(this, BusinessError.prototype);
  }
}
//役割: プログラムの中で「入力が足りない」「お金が足りない」といった、システムが想定している**「業務上の失敗」**を表現します。

//特徴:

//通常の Error クラスを継承して作られています。

//これを使うことで、「プログラムが壊れた（バグ）」のか「ユーザーの操作がダメだった（業務エラー）」のかを区別できます。