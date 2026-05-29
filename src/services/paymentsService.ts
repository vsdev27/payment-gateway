import mongoose from 'mongoose';
import PaymentTransaction, { PaymentTransactionDoc } from '../models/transaction.schema';
import { PaymentStatus } from '../utils/enum';
import { PaymentStateMachine } from './stateMachine';
import { MockBankService } from './mockBank';
import { cardsService } from './cardsService';
import { metricsService } from './metricsService';
import { scheduleRetry } from './retryService';
import { throwError } from '../utils/helpers';
import { logger } from '../utils/logger';
import { formattedApiResponse } from '../utils/responseHandler';
import { statusCodes } from '../utils/statusCodes';
import { isTransientBankError } from '../utils/errors';

export class PaymentsService {
  private readonly maxBankAttempts = 4; // initial + 3 retries

  async createPayment(
    userId: string,
    dto: { cardToken: string; amount: number; currency?: string; idempotencyKey?: string },
    idempotencyKeyHeader: string | undefined,
    mockScenarioHeader: string | undefined
  ) {
    const key = idempotencyKeyHeader || dto.idempotencyKey;
    const currency = (dto.currency || 'USD').toUpperCase();

    // 1. Idempotency Check
    if (key) {
      const existing = await PaymentTransaction.findOne({
        userId: new mongoose.Types.ObjectId(userId),
        idempotencyKey: key,
      });

      if (existing) {
        if (
          existing.cardToken === dto.cardToken &&
          existing.amount === dto.amount &&
          existing.currency === currency
        ) {
          return formattedApiResponse(
            true,
            statusCodes.OK,
            this.serializeTxn(existing),
            'Idempotency key hit — returning existing payment'
          );
        }
        throwError('Idempotency key reused with different payload', statusCodes.CONFLICT);
      }
    }

    // 2. Fetch Card details to verify ownership and derive details
    const card = await cardsService.getOwnedCardOrThrow(userId, dto.cardToken);

    // 3. Create Transaction in INITIATED state
    let txn: PaymentTransactionDoc;
    try {
      txn = await PaymentTransaction.create({
        userId: new mongoose.Types.ObjectId(userId),
        cardToken: dto.cardToken,
        amount: dto.amount,
        currency,
        status: PaymentStatus.INITIATED,
        statusHistory: [
          {
            status: PaymentStatus.INITIATED,
            at: new Date(),
            note: 'Transaction created',
          },
        ],
        idempotencyKey: key,
        version: 0,
      });
    } catch (e: any) {
      // Handle MongoDB Duplicate Key (11000) for idempotency race conditions
      if (e.code === 11000 && key) {
        const dup = await PaymentTransaction.findOne({
          userId: new mongoose.Types.ObjectId(userId),
          idempotencyKey: key,
        });
        if (
          dup &&
          dup.cardToken === dto.cardToken &&
          dup.amount === dto.amount &&
          dup.currency === currency
        ) {
          return formattedApiResponse(
            true,
            statusCodes.OK,
            this.serializeTxn(dup),
            'Idempotency key conflict resolved — returning existing payment'
          );
        }
        throwError('Idempotency key conflict', statusCodes.CONFLICT);
      }
      throw e;
    }

    // 4. Transition to PROCESSING state
    await this.transition(txn, PaymentStatus.PROCESSING, 'Calling acquirer bank');

    // 5. Try immediate payment attempt
    try {
      const result = await this.processPaymentAttempt(txn._id.toString(), 0, mockScenarioHeader);
      return formattedApiResponse(
        result.status === PaymentStatus.FAILED ? false : true,
        result.status === PaymentStatus.FAILED ? statusCodes.BAD_REQUEST : statusCodes.CREATED,
        this.serializeTxn(result),
        result.status === PaymentStatus.FAILED ? 'Payment declined' : 'Payment successful'
      );
    } catch (error: any) {
      // In case processPaymentAttempt throws error directly (e.g. for non-retriable HTTP errors)
      const reloadedTxn = await PaymentTransaction.findById(txn._id);
      return formattedApiResponse(
        false,
        error.statusCode || statusCodes.BAD_REQUEST,
        reloadedTxn ? this.serializeTxn(reloadedTxn) : null,
        error.message || 'Payment processing failed'
      );
    }
  }

  async processPaymentAttempt(
    transactionId: string,
    attempt: number,
    scenarioHeader?: string
  ): Promise<PaymentTransactionDoc> {
    const started = Date.now();
    const txn = await PaymentTransaction.findById(transactionId);
    if (!txn) {
      throwError('Transaction not found', statusCodes.NOT_FOUND);
      return null as any;
    }

    // Concurrency check / double-processing prevention
    if (txn.status !== PaymentStatus.PROCESSING && txn.status !== PaymentStatus.RETRYING) {
      return txn;
    }

    // Ensure we transition to PROCESSING if we were in RETRYING
    if (txn.status === PaymentStatus.RETRYING) {
      await this.transition(txn, PaymentStatus.PROCESSING, `Retry attempt ${attempt + 1} started`);
    }

    // Fetch Card to decrypt PAN
    const card = await cardsService.getOwnedCardOrThrow(txn.userId.toString(), txn.cardToken);
    const pan = cardsService.decryptPanForBank(card);

    try {
      const bankResult = await MockBankService.charge({
        amountMinor: txn.amount,
        currency: txn.currency,
        panLast4: pan.slice(-4),
        cardToken: txn.cardToken,
        expMonth: card.expMonth,
        expYear: card.expYear,
        scenarioHeader,
      });

      // 1. Success transition
      txn.acquirerRef = bankResult.bankReference;
      await this.transition(txn, PaymentStatus.AUTHORIZED, 'Authorized by acquirer bank');
      await this.transition(txn, PaymentStatus.CAPTURED, 'Funds captured successfully');

      const durationMs = Date.now() - started;
      metricsService.recordPayment(durationMs, true);
      logger.info('Payment succeeded', {
        transactionId,
        bankRef: bankResult.bankReference,
        durationMs,
      });

      return txn;
    } catch (error: any) {
      const durationMs = Date.now() - started;
      const retriable = isTransientBankError(error) && attempt < this.maxBankAttempts - 1;

      if (retriable) {
        logger.warn(`Transient error encountered, scheduling retry ${attempt + 1}/${this.maxBankAttempts - 1}`, {
          transactionId,
          error: error.message,
        });
        
        // Record retry attempt log but keep state in RETRYING via scheduler
        await scheduleRetry(transactionId, attempt, scenarioHeader);
        
        // Reload transaction after schedule retry updates state
        const updated = await PaymentTransaction.findById(transactionId);
        return updated || txn;
      } else {
        // Permanent failure
        await this.failTransaction(txn, error);
        metricsService.recordPayment(durationMs, false);
        logger.error('Payment failed', {
          transactionId,
          error: error.message,
          code: error.code || 'UNKNOWN',
        });
        
        // Wrap and throw to bubble up to API handlers
        const wrappedError: any = new Error(error.message || 'Payment failed');
        wrappedError.statusCode = error.httpStatus || statusCodes.BAD_REQUEST;
        wrappedError.code = error.code || 'BANK_ERROR';
        throw wrappedError;
      }
    }
  }

  async getTransaction(userId: string, id: string) {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throwError('Invalid transaction ID', statusCodes.BAD_REQUEST);
      return null as any;
    }
    const txn = await PaymentTransaction.findById(id);
    if (!txn || txn.userId.toString() !== userId) {
      throwError('Transaction not found', statusCodes.NOT_FOUND);
      return null as any;
    }
    return formattedApiResponse(true, statusCodes.OK, this.serializeTxn(txn), 'Transaction details retrieved');
  }

  async listTransactions(userId: string, query: { page?: number; limit?: number; state?: PaymentStatus }) {
    const page = Math.max(Number(query.page || 1), 1);
    const limit = Math.min(Math.max(Number(query.limit || 20), 1), 100);
    const skip = (page - 1) * limit;

    const filter: Record<string, any> = {
      userId: new mongoose.Types.ObjectId(userId),
    };

    if (query.state && Object.values(PaymentStatus).includes(query.state)) {
      filter.status = query.state;
    }

    const [items, total] = await Promise.all([
      PaymentTransaction.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      PaymentTransaction.countDocuments(filter),
    ]);

    const formattedData = items.map((t: any) => ({
      id: t._id.toString(),
      cardToken: t.cardToken,
      amount: t.amount,
      currency: t.currency,
      status: t.status,
      statusHistory: t.statusHistory,
      acquirerRef: t.acquirerRef,
      errorCode: t.errorCode,
      errorMessage: t.errorMessage,
      idempotencyKey: t.idempotencyKey,
      createdAt: t.createdAt,
      updatedAt: t.updatedAt,
    }));

    const meta = { total, page, limit };
    return formattedApiResponse(true, statusCodes.OK, formattedData, 'Transactions listed', undefined, undefined, meta);
  }

  private async transition(txn: PaymentTransactionDoc, to: PaymentStatus, note?: string) {
    PaymentStateMachine.assertTransition(txn.status, to);

    // Optimistic lock concurrency check (use findOneAndUpdate to check version matching)
    const result = await PaymentTransaction.findOneAndUpdate(
      { _id: txn._id, version: txn.version },
      {
        status: to,
        $inc: { version: 1 },
        $push: {
          statusHistory: {
            status: to,
            at: new Date(),
            note,
          },
        },
      },
      { new: true }
    );

    if (!result) {
      throwError('Concurrent modification detected during state transition', statusCodes.CONFLICT);
    }

    // Sync current in-memory txn document details
    txn.status = result!.status;
    txn.statusHistory = result!.statusHistory;
    txn.version = result!.version;
  }

  private async failTransaction(txn: PaymentTransactionDoc, error: any) {
    const code = error.code || 'UNKNOWN';
    const message = error.message || 'Payment failed';

    // Apply updates directly via database check or atomic locks
    const result = await PaymentTransaction.findOneAndUpdate(
      { _id: txn._id, version: txn.version },
      {
        status: PaymentStatus.FAILED,
        errorCode: code,
        errorMessage: message,
        $inc: { version: 1 },
        $push: {
          statusHistory: {
            status: PaymentStatus.FAILED,
            at: new Date(),
            note: message,
          },
        },
      },
      { new: true }
    );

    if (result) {
      txn.status = result.status;
      txn.statusHistory = result.statusHistory;
      txn.version = result.version;
      txn.errorCode = result.errorCode;
      txn.errorMessage = result.errorMessage;
    }
  }

  private serializeTxn(txn: PaymentTransactionDoc) {
    return {
      id: txn._id.toString(),
      cardToken: txn.cardToken,
      amount: txn.amount,
      currency: txn.currency,
      status: txn.status,
      statusHistory: txn.statusHistory,
      acquirerRef: txn.acquirerRef,
      errorCode: txn.errorCode,
      errorMessage: txn.errorMessage,
      idempotencyKey: txn.idempotencyKey,
      createdAt: txn.createdAt,
      updatedAt: txn.updatedAt,
    };
  }
}

export const paymentsService = new PaymentsService();
