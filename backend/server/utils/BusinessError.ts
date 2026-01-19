export class BusinessError extends Error {
  constructor(public appMessage: AppMessage) {
    super(appMessage.message);
    this.name = 'BusinessError';
    Object.setPrototypeOf(this, BusinessError.prototype);
  }
}