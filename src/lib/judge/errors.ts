/** Judge0 báo hết quota (HTTP 429): người gọi cần park bài nộp và đánh dấu hết quota trong ngày. */
export class QuotaExceededError extends Error {
  constructor(message = 'Judge quota exceeded') {
    super(message);
    this.name = 'QuotaExceededError';
  }
}
