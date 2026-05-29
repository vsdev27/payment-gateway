import { Request, Response, NextFunction } from 'express';
import { cardsService } from '../services/cardsService';
import { sendPaymentApiResponse } from '../utils/responseHandler';

export class CardsController {
  async addCard(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.userId!;
      const { pan, expMonth, expYear } = req.body;
      const response = await cardsService.addCard(userId, pan, expMonth, expYear);
      return sendPaymentApiResponse(res, response);
    } catch (error) {
      next(error);
    }
  }

  async listCards(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.userId!;
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 20;
      const response = await cardsService.listCards(userId, page, limit);
      return sendPaymentApiResponse(res, response);
    } catch (error) {
      next(error);
    }
  }
}

export const cardsController = new CardsController();
