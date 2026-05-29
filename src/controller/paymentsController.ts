import { Request, Response, NextFunction } from 'express';
import { paymentsService } from '../services/paymentsService';
import { sendPaymentApiResponse } from '../utils/responseHandler';

export class PaymentsController {
  async createPayment(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.userId!;
      const idempotencyKeyHeader = req.get('Idempotency-Key');
      const mockScenarioHeader = req.get('X-Mock-Bank-Scenario');
      
      const response = await paymentsService.createPayment(
        userId,
        req.body,
        idempotencyKeyHeader,
        mockScenarioHeader
      );
      
      return sendPaymentApiResponse(res, response);
    } catch (error) {
      next(error);
    }
  }

  async getTransaction(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.userId!;
      const transactionId = req.params.id as string;
      const response = await paymentsService.getTransaction(userId, transactionId);
      return sendPaymentApiResponse(res, response);
    } catch (error) {
      next(error);
    }
  }

  async listTransactions(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.userId!;
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 20;
      const state = req.query.state as any;

      const response = await paymentsService.listTransactions(userId, {
        page,
        limit,
        state,
      });
      return sendPaymentApiResponse(res, response);
    } catch (error) {
      next(error);
    }
  }
}

export const paymentsController = new PaymentsController();
