import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { ENV } from '../utils/envConfig';
import { formattedApiResponse, sendPaymentApiResponse } from '../utils/responseHandler';
import { statusCodes } from '../utils/statusCodes';

declare global {
  namespace Express {
    interface Request {
      userId?: string;
    }
  }
}

export const jwtAuth = (req: Request, res: Response, next: NextFunction) => {
  const authHeader = req.get('Authorization');

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return sendPaymentApiResponse(
      res,
      formattedApiResponse(false, statusCodes.UNAUTHORIZED, null, 'Authentication required')
    );
  }

  const token = authHeader.split(' ')[1];

  try {
    const decoded: any = jwt.verify(token, ENV.JWT_SECRET);
    // JWT sub is the user id
    req.userId = decoded.sub;
    next();
  } catch (error) {
    return sendPaymentApiResponse(
      res,
      formattedApiResponse(false, statusCodes.UNAUTHORIZED, null, 'Invalid or expired token')
    );
  }
};
