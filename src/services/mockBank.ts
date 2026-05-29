import { MockBankScenario } from '../utils/enum';
import { ENV } from '../utils/envConfig';
import {
  CardExpiredError,
  InsufficientFundsError,
  InvalidCardError,
  BankTimeoutError,
  BankRateLimitError,
  BankServerError,
  BankConnectionError,
} from '../utils/errors';

export interface MockBankChargeInput {
  amountMinor: number;
  currency: string;
  panLast4: string;
  cardToken: string;
  expMonth: number;
  expYear: number;
  scenarioHeader?: string;
}

export interface MockBankChargeResult {
  bankReference: string;
}

export class MockBankService {
  static async charge(input: MockBankChargeInput): Promise<MockBankChargeResult> {
    const scenario = this.resolveScenario(input);
    await this.simulateLatency();

    // Check expiration date
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth() + 1; // getMonth is 0-indexed

    if (
      input.expYear < currentYear ||
      (input.expYear === currentYear && input.expMonth < currentMonth)
    ) {
      throw new CardExpiredError();
    }

    switch (scenario) {
      case MockBankScenario.INSUFFICIENT_FUNDS:
        throw new InsufficientFundsError();
      case MockBankScenario.INVALID_CARD:
        throw new InvalidCardError();
      case MockBankScenario.CARD_EXPIRED:
        throw new CardExpiredError();
      case MockBankScenario.TIMEOUT:
        throw new BankTimeoutError();
      case MockBankScenario.RATE_LIMIT:
        throw new BankRateLimitError();
      case MockBankScenario.SERVER_ERROR:
        throw new BankServerError(502);
      case MockBankScenario.CONNECTION_ERROR:
        throw new BankConnectionError();
      case MockBankScenario.SUCCESS:
      default:
        return {
          bankReference: `mock_${input.cardToken.slice(0, 8)}_${input.amountMinor}`,
        };
    }
  }

  private static resolveScenario(input: MockBankChargeInput): MockBankScenario {
    const allowHeaders = ENV.ALLOW_MOCK_BANK_HEADERS;
    if (allowHeaders && input.scenarioHeader) {
      const v = input.scenarioHeader.toUpperCase();
      if (Object.values(MockBankScenario).includes(v as MockBankScenario)) {
        return v as MockBankScenario;
      }
    }
    return MockBankScenario.SUCCESS;
  }

  private static async simulateLatency(): Promise<void> {
    // Add small latency
    await new Promise((r) => setTimeout(r, 5));
  }
}
