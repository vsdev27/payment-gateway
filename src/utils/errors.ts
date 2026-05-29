export class BankError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly httpStatus = 402
  ) {
    super(message);
    this.name = 'BankError';
  }
}

export class InsufficientFundsError extends BankError {
  constructor() {
    super('Insufficient funds', 'INSUFFICIENT_FUNDS', 402);
    this.name = 'InsufficientFundsError';
  }
}

export class InvalidCardError extends BankError {
  constructor() {
    super('Invalid card', 'INVALID_CARD', 400);
    this.name = 'InvalidCardError';
  }
}

export class CardExpiredError extends BankError {
  constructor() {
    super('Card expired', 'CARD_EXPIRED', 400);
    this.name = 'CardExpiredError';
  }
}

/** Thrown when the mock bank simulates a timeout (non-HTTP, retriable). */
export class BankTimeoutError extends Error {
  constructor() {
    super('Upstream bank timeout');
    this.name = 'BankTimeoutError';
  }
}

/** Thrown for HTTP 429 from bank (retriable). */
export class BankRateLimitError extends Error {
  constructor() {
    super('Upstream bank rate limited');
    this.name = 'BankRateLimitError';
  }
}

/** Thrown for HTTP 5xx from bank (retriable). */
export class BankServerError extends Error {
  public readonly statusCode: number;
  constructor(statusCode: number) {
    super(`Upstream bank error ${statusCode}`);
    this.name = 'BankServerError';
    this.statusCode = statusCode;
  }
}

/** Simulated connection failure (retriable). */
export class BankConnectionError extends Error {
  constructor() {
    super('Upstream bank connection error');
    this.name = 'BankConnectionError';
  }
}

export function isTransientBankError(error: any): boolean {
  if (!error || typeof error !== 'object') return false;
  const name = error.name || error.constructor?.name;
  if (name === 'BankTimeoutError') return true;
  if (name === 'BankRateLimitError') return true;
  if (name === 'BankConnectionError') return true;
  if (name === 'BankServerError' && typeof error.statusCode === 'number') {
    return error.statusCode >= 500 && error.statusCode < 600;
  }
  const msg = String(error.message ?? '');
  if (/timeout|ETIMEDOUT|ECONNRESET|ECONNREFUSED|EAI_AGAIN/i.test(msg)) {
    return true;
  }
  return false;
}
