import { Request, Response, NextFunction } from 'express';
import { usersService } from '../services/usersService';
import { sendPaymentApiResponse } from '../utils/responseHandler';

export class AuthController {
  async register(req: Request, res: Response, next: NextFunction) {
    try {
      const { email, password } = req.body;
      const response = await usersService.register(email, password);
      return sendPaymentApiResponse(res, response);
    } catch (error) {
      next(error);
    }
  }

  async login(req: Request, res: Response, next: NextFunction) {
    try {
      const { email, password } = req.body;
      const response = await usersService.login(email, password);
      return sendPaymentApiResponse(res, response);
    } catch (error) {
      next(error);
    }
  }
}

export const authController = new AuthController();
