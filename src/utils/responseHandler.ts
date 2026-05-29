import { Response } from "express";

export const formattedApiResponse = (
  success: boolean,
  statusCode: number,
  data?: any,
  message?: string,
  transactionStatus?: string,
  rejectionCode?: string,
  meta?: any
) => {
  const response: any = {
    success,
    statusCode,
  };

  if (data !== undefined && data !== null) {
    response.data = data;
  }

  if (message !== undefined && message !== null) {
    response.message = message;
  }

  if (transactionStatus !== undefined && transactionStatus !== null) {
    response.status = transactionStatus;
  }

  if (rejectionCode !== undefined && rejectionCode !== null) {
    response.rejectionCode = rejectionCode;
  }

  if (meta !== undefined && meta !== null) {
    response.meta = meta;
  }

  return response;
};

export const sendPaymentApiResponse = (res: Response, response: any) => {
  const { statusCode, ...rest } = response;
  return res.status(statusCode).json(rest);
};
