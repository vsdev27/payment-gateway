import mongoose, { Schema, Document } from 'mongoose';

export interface CardInstrumentDoc extends Document {
  userId: mongoose.Types.ObjectId;
  token: string;
  secureData: string;
  last4: string;
  brand: string;
  expMonth: number;
  expYear: number;
  maskedPan: string;
  createdAt: Date;
  updatedAt: Date;
}

const cardInstrumentSchema = new Schema<CardInstrumentDoc>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  token: { type: String, required: true, unique: true, index: true },
  secureData: { type: String, required: true },
  last4: { type: String, required: true },
  brand: { type: String, required: true },
  expMonth: { type: Number, required: true, min: 1, max: 12 },
  expYear: { type: Number, required: true },
  maskedPan: { type: String, required: true },
}, { timestamps: true, collection: 'card_instruments' });

// Compound index for user listing
cardInstrumentSchema.index({ userId: 1, createdAt: -1 });

const CardInstrument = mongoose.model<CardInstrumentDoc>('CardInstrument', cardInstrumentSchema);
export default CardInstrument;
