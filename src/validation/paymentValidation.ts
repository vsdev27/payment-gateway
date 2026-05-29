import { z } from 'zod';

export const registerSchema = z.object({
  email: z.string({ required_error: 'Email is required' }).email('Invalid email address'),
  password: z.string({ required_error: 'Password is required' }).min(6, 'Password must be at least 6 characters'),
});

export const addCardSchema = z.object({
  pan: z.string({ required_error: 'PAN is required' })
    .transform(val => val.replace(/\D/g, ''))
    .refine(val => val.length >= 12 && val.length <= 19, 'PAN must be between 12 and 19 digits'),
  expMonth: z.number({ required_error: 'expMonth is required' }).int().min(1).max(12),
  expYear: z.number({ required_error: 'expYear is required' }).int(),
});

export const createPaymentSchema = z.object({
  cardToken: z.string({ required_error: 'cardToken is required' }).min(1, 'cardToken cannot be empty'),
  amount: z.number({ required_error: 'amount is required' }).int().positive('amount must be positive'),
  currency: z.string().length(3, 'currency must be a 3-letter ISO code').optional(),
  idempotencyKey: z.string().optional(),
});
