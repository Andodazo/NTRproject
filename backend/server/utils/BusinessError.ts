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