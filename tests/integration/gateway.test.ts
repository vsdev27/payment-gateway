import supertest from 'supertest';
import mongoose from 'mongoose';
import { app } from '../../src/server';
import User from '../../src/models/user.schema';
import CardInstrument from '../../src/models/card-token.schema';
import PaymentTransaction from '../../src/models/transaction.schema';
import { PaymentStatus } from '../../src/utils/enum';

const request = supertest(app);

describe('Payment Gateway API Integration Tests', () => {
  let token: string;
  let userId: string;
  let cardToken: string;

  beforeEach(async () => {
    // 1. Create test user
    const email = `test-${Date.now()}@example.com`;
    const password = 'password123';
    
    const regRes = await request
      .post('/api/auth/register')
      .send({ email, password });
      
    expect(regRes.status).toBe(201);
    token = regRes.body.data.accessToken;
    userId = regRes.body.data.user.id;

    // 2. Tokenize a card
    const cardRes = await request
      .post('/api/cards')
      .set('Authorization', `Bearer ${token}`)
      .send({
        pan: '4242424242424242', // Valid Luhn card
        expMonth: 12,
        expYear: new Date().getFullYear() + 2,
      });

    expect(cardRes.status).toBe(201);
    cardToken = cardRes.body.data.token;
  });

  afterEach(async () => {
    await User.deleteMany({});
    await CardInstrument.deleteMany({});
    await PaymentTransaction.deleteMany({});
  });

  describe('Auth Endpoints', () => {
    it('should prevent registration of existing email', async () => {
      const existingUser = await User.findOne({ _id: userId });
      
      const res = await request
        .post('/api/auth/register')
        .send({
          email: existingUser!.email,
          password: 'password123',
        });
        
      expect(res.status).toBe(409);
    });

    it('should login successfully with correct credentials', async () => {
      const existingUser = await User.findOne({ _id: userId });
      const res = await request
        .post('/api/auth/login')
        .send({
          email: existingUser!.email,
          password: 'password123',
        });
        
      expect(res.status).toBe(200);
      expect(res.body.data.accessToken).toBeDefined();
    });
  });

  describe('Card Tokenization Endpoints', () => {
    it('should retrieve list of cards', async () => {
      const res = await request
        .get('/api/cards')
        .set('Authorization', `Bearer ${token}`);
        
      expect(res.status).toBe(200);
      expect(res.body.data.length).toBe(1);
      expect(res.body.data[0].token).toBe(cardToken);
    });

    it('should fail to tokenize expired card', async () => {
      const res = await request
        .post('/api/cards')
        .set('Authorization', `Bearer ${token}`)
        .send({
          pan: '4242424242424242',
          expMonth: 1,
          expYear: new Date().getFullYear() - 1, // Past year
        });
        
      expect(res.status).toBe(400);
    });
  });

  describe('Payment Charging & Retries', () => {
    it('should complete payment successfully for standard scenario', async () => {
      const res = await request
        .post('/api/payments')
        .set('Authorization', `Bearer ${token}`)
        .send({
          cardToken,
          amount: 5000, // $50.00
          currency: 'USD',
        });
        
      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.status).toBe(PaymentStatus.CAPTURED);
      expect(res.body.data.acquirerRef).toBeDefined();
    });

    it('should handle permanent decline scenario (INSUFFICIENT_FUNDS)', async () => {
      const res = await request
        .post('/api/payments')
        .set('Authorization', `Bearer ${token}`)
        .set('X-Mock-Bank-Scenario', 'INSUFFICIENT_FUNDS')
        .send({
          cardToken,
          amount: 5000,
          currency: 'USD',
        });
        
      expect(res.status).toBe(402); // Declines return 402 Payment Required
      expect(res.body.success).toBe(false);
      expect(res.body.data.status).toBe(PaymentStatus.FAILED);
      expect(res.body.data.errorCode).toBe('INSUFFICIENT_FUNDS');
    });

    it('should trigger retry queue scheduling for transient errors (TIMEOUT)', async () => {
      const res = await request
        .post('/api/payments')
        .set('Authorization', `Bearer ${token}`)
        .set('X-Mock-Bank-Scenario', 'TIMEOUT')
        .send({
          cardToken,
          amount: 5000,
          currency: 'USD',
        });
        
      expect(res.status).toBe(201); // Initiated transaction starts retries and returns the current state
      expect(res.body.success).toBe(true);
      expect(res.body.data.status).toBe(PaymentStatus.RETRYING);
    });
  });

  describe('Idempotency Checks', () => {
    it('should return identical response when same idempotency key is used', async () => {
      const key = 'idem-key-123';
      const body = {
        cardToken,
        amount: 1000,
        currency: 'USD',
        idempotencyKey: key,
      };

      const res1 = await request
        .post('/api/payments')
        .set('Authorization', `Bearer ${token}`)
        .send(body);

      expect(res1.status).toBe(201);
      const originalTxnId = res1.body.data.id;

      // Duplicate request
      const res2 = await request
        .post('/api/payments')
        .set('Authorization', `Bearer ${token}`)
        .send(body);

      expect(res2.status).toBe(200);
      expect(res2.body.data.id).toBe(originalTxnId);
      expect(res2.body.message).toContain('Idempotency key hit');
    });

    it('should conflict when same idempotency key is reused with different payload', async () => {
      const key = 'idem-key-456';
      
      const res1 = await request
        .post('/api/payments')
        .set('Authorization', `Bearer ${token}`)
        .send({
          cardToken,
          amount: 1000,
          currency: 'USD',
          idempotencyKey: key,
        });

      expect(res1.status).toBe(201);

      // Reused key with different amount
      const res2 = await request
        .post('/api/payments')
        .set('Authorization', `Bearer ${token}`)
        .send({
          cardToken,
          amount: 2000, // Different amount
          currency: 'USD',
          idempotencyKey: key,
        });

      expect(res2.status).toBe(409); // Conflict
    });
  });

  describe('Transaction History Endpoints', () => {
    it('should list transactions and get specific transaction details', async () => {
      const payRes = await request
        .post('/api/payments')
        .set('Authorization', `Bearer ${token}`)
        .send({
          cardToken,
          amount: 1500,
          currency: 'USD',
        });
        
      const txnId = payRes.body.data.id;

      // 1. List transactions
      const listRes = await request
        .get('/api/payments')
        .set('Authorization', `Bearer ${token}`);
        
      expect(listRes.status).toBe(200);
      expect(listRes.body.data.length).toBe(1);
      expect(listRes.body.data[0].id).toBe(txnId);

      // 2. Fetch specific transaction
      const detailRes = await request
        .get(`/api/payments/${txnId}`)
        .set('Authorization', `Bearer ${token}`);
        
      expect(detailRes.status).toBe(200);
      expect(detailRes.body.data.id).toBe(txnId);
      expect(detailRes.body.data.statusHistory.length).toBeGreaterThan(0);
    });
  });
});
