import mongoose, { Schema, Document } from 'mongoose';
import { PaymentStatus } from '../utils/enum';

export interface StatusTransition {
  status: PaymentStatus;
  at: Date;
  note?: string;
}

export interface PaymentTransactionDoc extends Document {
  userId: mongoose.Types.ObjectId;
  cardToken: string;
  amount: number;
  currency: string;
  status: PaymentStatus;
  statusHistory: StatusTransition[];
  idempotencyKey?: string;
  acquirerRef?: string;
  errorCode?: string;
  errorMessage?: string;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

const statusTransitionSchema = new Schema<StatusTransition>({
  status: { type: String, enum: Object.values(PaymentStatus), required: true },
  at: { type: Date, default: Date.now },
  note: { type: String },
}, { _id: false });

const paymentTransactionSchema = new Schema<PaymentTransactionDoc>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  cardToken: { type: String, required: true },
  amount: { type: Number, required: true },
  currency: { type: String, required: true, default: 'USD', uppercase: true },
  status: { type: String, enum: Object.values(PaymentStatus), required: true },
  statusHistory: { type: [statusTransitionSchema], default: [] },
  idempotencyKey: { type: String, sparse: true },
  acquirerRef: { type: String },
  errorCode: { type: String },
  errorMessage: { type: String },
  version: { type: Number, default: 0 },
}, { timestamps: true, collection: 'payment_transactions' });

// Compound index for idempotency per user
paymentTransactionSchema.index(
  { userId: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $type: 'string' } },
  }
);

// Listing index
paymentTransactionSchema.index({ userId: 1, createdAt: -1 });

const PaymentTransaction = mongoose.model<PaymentTransactionDoc>('PaymentTransaction', paymentTransactionSchema);
export default PaymentTransaction;
