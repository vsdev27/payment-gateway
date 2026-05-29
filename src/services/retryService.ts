import { Queue, Worker, Job } from 'bullmq';
import Redis from 'ioredis';
import { ENV } from '../utils/envConfig';
import { logger } from '../utils/logger';
import { PaymentStatus } from '../utils/enum';
import PaymentTransaction from '../models/transaction.schema';
import { paymentsService } from './paymentsService';

const redisConfig = {
  host: ENV.REDIS_HOST || '127.0.0.1',
  port: Number(ENV.REDIS_PORT) || 6379,
  maxRetriesPerRequest: null as any,
};

let redisConnection: Redis | null = null;
export let retryQueue: Queue | null = null;
let retryWorker: Worker | null = null;

export const calculateBackoffDelay = (attempt: number): number => {
  if (process.env.NODE_ENV === 'test') return 1;
  const base = ENV.RETRY_BASE_DELAY_MS || 1000;
  const max = ENV.RETRY_MAX_DELAY_MS || 30000;
  const cap = Math.min(max, base * 2 ** attempt);
  // Full jitter
  return Math.floor(Math.random() * cap);
};

export const scheduleRetry = async (
  transactionId: string,
  attempt: number,
  scenarioHeader?: string
) => {
  const delayMs = calculateBackoffDelay(attempt);

  // Update state to RETRYING in DB
  const txn = await PaymentTransaction.findById(transactionId);
  if (txn) {
    txn.status = PaymentStatus.RETRYING;
    txn.statusHistory.push({
      status: PaymentStatus.RETRYING,
      at: new Date(),
      note: `Scheduled retry attempt ${attempt + 1}`,
    });
    await txn.save();
  }

  if (retryQueue) {
    await retryQueue.add(
      `retry_${transactionId}`,
      { transactionId, attempt, scenarioHeader },
      { delay: delayMs, removeOnComplete: true, removeOnFail: true }
    );
    logger.info(
      `Scheduled retry in ${delayMs}ms for transaction ${transactionId} (attempt ${attempt + 1})`
    );
  }
};

export const startRetryWorker = () => {
  if (retryQueue) return;

  logger.info('Initializing BullMQ Redis connection and retry queue...');

  redisConnection = new Redis(redisConfig);
  retryQueue = new Queue('paymentRetryQueue', { connection: redisConnection as any });

  retryWorker = new Worker(
    'paymentRetryQueue',
    async (job: Job) => {
      const { transactionId, attempt, scenarioHeader } = job.data;
      logger.info(`Processing queued retry job for transaction ${transactionId}, attempt ${attempt + 1}`);

      try {
        await paymentsService.processPaymentAttempt(transactionId, attempt + 1, scenarioHeader);
      } catch (error: any) {
        logger.error(`Retry worker failed to process job for ${transactionId}: ${error.message}`);
        throw error;
      }
    },
    { connection: redisConnection as any }
  );

  retryWorker.on('completed', (job: Job) => {
    logger.info(`Retry job completed successfully for txn ${job.data.transactionId}`);
  });

  retryWorker.on('failed', (job: Job | undefined, err: Error) => {
    logger.error(`Retry job failed for txn ${job?.data?.transactionId}: ${err.message}`);
  });
};

export const stopRetryWorker = async () => {
  logger.info('Stopping BullMQ retry worker and queue...');
  if (retryWorker) {
    await retryWorker.close();
    retryWorker = null;
  }
  if (retryQueue) {
    await retryQueue.close();
    retryQueue = null;
  }
  if (redisConnection) {
    await redisConnection.quit();
    redisConnection = null;
  }
  logger.info('BullMQ retry worker and queue stopped');
};
