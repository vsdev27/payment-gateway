import { Router } from 'express';
import paymentRoutes from './paymentRoutes';

const router = Router();

// Mount all payment provider api routes
router.use('/api', paymentRoutes);

export default router;
