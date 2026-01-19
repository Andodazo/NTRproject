export class BusinessError extends Error {
  constructor(public appMessage: AppMessage) {
    super(appMessage.message);
    this.name = 'BusinessError';
    Object.setPrototypeOf(this, BusinessError.prototype);
  }
}

//役割: プログラムの中で「入力が足りない」「お金が足りない」といった、システムが想定している**「業務上の失敗」**を表現します。

//特徴:

//通常の Error クラスを継承して作られています。

//これを使うことで、「プログラムが壊れた（バグ）」のか「ユーザーの操作がダメだった（業務エラー）」のかを区別できます。