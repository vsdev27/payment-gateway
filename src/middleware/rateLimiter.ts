import { Request, Response, NextFunction } from 'express';
import { formattedApiResponse, sendPaymentApiResponse } from '../utils/responseHandler';
import { statusCodes } from '../utils/statusCodes';

const store = new Map<string, number[]>();

export const rateLimiter = (windowMs: number = 60000, maxRequests: number = 60) => {
  // Clean up old entries
  setInterval(() => {
    const now = Date.now();
    for (const [key, timestamps] of store.entries()) {
      const filtered = timestamps.filter((ts) => ts > now - windowMs);
      if (filtered.length === 0) store.delete(key);
      else store.set(key, filtered);
    }
  }, 60000).unref();

  return (req: Request, res: Response, next: NextFunction) => {
    const identifier = req.userId || req.ip || 'anonymous';
    const now = Date.now();

    let timestamps = store.get(identifier) || [];
    timestamps = timestamps.filter((ts) => ts > now - windowMs);

    if (timestamps.length >= maxRequests) {
      const retryAfter = Math.ceil((timestamps[0] + windowMs - now) / 1000);
      res.setHeader('Retry-After', retryAfter.toString());
      return sendPaymentApiResponse(
        res,
        formattedApiResponse(
          false,
          statusCodes.TOO_MANY_REQUESTS,
          null,
          `Too many requests. Please try again in ${retryAfter} seconds.`
        )
      );
    }

    timestamps.push(now);
    store.set(identifier, timestamps);

    res.setHeader('X-RateLimit-Limit', maxRequests.toString());
    res.setHeader('X-RateLimit-Remaining', (maxRequests - timestamps.length).toString());

    next();
  };
};
