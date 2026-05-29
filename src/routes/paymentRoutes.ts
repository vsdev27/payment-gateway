import { Router } from 'express';
import { authController } from '../controller/authController';
import { cardsController } from '../controller/cardsController';
import { paymentsController } from '../controller/paymentsController';
import { jwtAuth } from '../middleware/jwtAuth';
import { rateLimiter } from '../middleware/rateLimiter';
import { validateRequest } from '../validation/validation';
import {
  registerSchema,
  addCardSchema,
  createPaymentSchema,
} from '../validation/paymentValidation';
import { metricsService } from '../services/metricsService';
import { statusCodes } from '../utils/statusCodes';
import { formattedApiResponse, sendPaymentApiResponse } from '../utils/responseHandler';

const router = Router();

// ── Async wrapper to catch errors in Express routes ──
const use = (fn: any) => (req: any, res: any, next: any) =>
  Promise.resolve(fn(req, res, next)).catch(next);

// ══════════════════════════════════════
// Auth Routes (Public)
// ══════════════════════════════════════
router.post('/auth/register', use(validateRequest(registerSchema)), use(authController.register));
router.post('/auth/login', use(validateRequest(registerSchema)), use(authController.login));

// ══════════════════════════════════════
// Card Routes (JWT Authenticated)
// ══════════════════════════════════════
router.post(
  '/cards',
  use(jwtAuth),
  rateLimiter(60000, 100),
  use(validateRequest(addCardSchema)),
  use(cardsController.addCard)
);
router.get('/cards', use(jwtAuth), use(cardsController.listCards));

// ══════════════════════════════════════
// Payment Routes (JWT Authenticated)
// ══════════════════════════════════════
router.post(
  '/payments',
  use(jwtAuth),
  rateLimiter(60000, 100),
  use(validateRequest(createPaymentSchema)),
  use(paymentsController.createPayment)
);
router.get('/payments', use(jwtAuth), use(paymentsController.listTransactions));
router.get('/payments/:id', use(jwtAuth), use(paymentsController.getTransaction));

// ══════════════════════════════════════
// Metrics Routes (Public)
// ══════════════════════════════════════
router.get('/metrics/summary', (req, res) => {
  const summary = metricsService.getSummary();
  return sendPaymentApiResponse(res, formattedApiResponse(true, statusCodes.OK, summary, 'Metrics summary'));
});

// ══════════════════════════════════════
// Health Route (Public)
// ══════════════════════════════════════
router.get('/health', (req, res) => {
  return sendPaymentApiResponse(
    res,
    formattedApiResponse(true, statusCodes.OK, { status: 'healthy', timestamp: new Date().toISOString() }, 'Liveness health check')
  );
});

export default router;
