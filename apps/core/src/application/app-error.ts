export class AppError extends Error {
  constructor(
    public readonly statusCode: 400 | 401 | 403 | 404 | 409 | 422 | 502 | 503,
    public readonly code: string,
    message: string,
    public readonly detail: string,
    public readonly messageKey?: string,
    public readonly params?: Record<string, string | number>
  ) {
    super(message);
    this.name = 'AppError';
  }
}
