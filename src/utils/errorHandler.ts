import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { logger } from './logger';
import { formattedApiResponse, sendPaymentApiResponse } from './responseHandler';
import { statusCodes } from './statusCodes';

export const errorHandler = (
  error: any,
  req: Request,
  res: Response,
  next: NextFunction
) => {
  // Handle Zod validation errors
  if (error instanceof ZodError) {
    const formattedErrors = error.errors.reduce((acc: Record<string, string>, err: any) => {
      const path = err.path.join('.');
      acc[path] = err.message;
      return acc;
    }, {});

    return sendPaymentApiResponse(
      res,
      formattedApiResponse(
        false,
        statusCodes.UNPROCESSABLE_ENTITY,
        formattedErrors,
        'Validation failed'
      )
    );
  }

  // Handle known thrown errors with statusCode
  if (error.statusCode) {
    return sendPaymentApiResponse(
      res,
      formattedApiResponse(false, error.statusCode, null, error.message)
    );
  }

  // Check for Mongo Duplicate Key error (11000) if not caught elsewhere
  if (error.code === 11000) {
    return sendPaymentApiResponse(
      res,
      formattedApiResponse(false, statusCodes.CONFLICT, null, 'Duplicate key error or resource conflict')
    );
  }

  // Log unknown internal errors
  logger.error('Unhandled internal server error', {
    message: error.message,
    stack: error.stack,
    path: req.path,
    method: req.method,
  });

  return sendPaymentApiResponse(
    res,
    formattedApiResponse(false, statusCodes.INTERNAL_SERVER_ERROR, null, 'Something went wrong')
  );
};
