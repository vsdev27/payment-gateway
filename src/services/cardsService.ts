import crypto from 'crypto';
import CardInstrument, { CardInstrumentDoc } from '../models/card-token.schema';
import { isValidLuhn, inferCardBrand, maskPanDigits } from '../utils/luhn';
import { encryptUtf8, decryptUtf8 } from '../utils/crypto';
import { throwError } from '../utils/helpers';
import mongoose from 'mongoose';
import { formattedApiResponse } from '../utils/responseHandler';
import { statusCodes } from '../utils/statusCodes';

export class CardsService {
  async addCard(userId: string, pan: string, expMonth: number, expYear: number) {
    const cleanPan = pan.replace(/\D/g, '');

    if (!isValidLuhn(cleanPan)) {
      throwError('Invalid card number', 400);
    }

    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth() + 1;

    if (
      expYear < currentYear ||
      (expYear === currentYear && expMonth < currentMonth)
    ) {
      throwError('Card is expired', 400);
    }

    const token = crypto.randomBytes(24).toString('base64url');
    const secureData = encryptUtf8(JSON.stringify({ pan: cleanPan }));

    const card = await CardInstrument.create({
      userId: new mongoose.Types.ObjectId(userId),
      token,
      secureData,
      last4: cleanPan.slice(-4),
      brand: inferCardBrand(cleanPan),
      expMonth,
      expYear,
      maskedPan: maskPanDigits(cleanPan),
    });

    return formattedApiResponse(true, statusCodes.CREATED, {
      token: card.token,
      brand: card.brand,
      maskedPan: card.maskedPan,
      expMonth: card.expMonth,
      expYear: card.expYear,
    }, 'Card tokenized successfully');
  }

  async listCards(userId: string, page = 1, limit = 20) {
    const safeLimit = Math.min(Math.max(limit, 1), 100);
    const skip = (Math.max(page, 1) - 1) * safeLimit;

    const [items, total] = await Promise.all([
      CardInstrument.find({ userId: new mongoose.Types.ObjectId(userId) })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(safeLimit)
        .lean(),
      CardInstrument.countDocuments({ userId: new mongoose.Types.ObjectId(userId) }),
    ]);

    const formattedData = items.map((c) => ({
      token: c.token,
      brand: c.brand,
      maskedPan: c.maskedPan,
      expMonth: c.expMonth,
      expYear: c.expYear,
      createdAt: c.createdAt,
    }));

    const meta = { total, page, limit: safeLimit };
    return formattedApiResponse(true, statusCodes.OK, formattedData, 'Cards listed', undefined, undefined, meta);
  }

  async getOwnedCardOrThrow(userId: string, token: string): Promise<CardInstrumentDoc> {
    const card = await CardInstrument.findOne({ token });
    if (!card) {
      throwError('Card token not found', 404);
      return null as any;
    }
    if (card.userId.toString() !== userId) {
      throwError('Access denied: card token does not belong to the current user', 403);
      return null as any;
    }
    return card;
  }

  decryptPanForBank(card: CardInstrumentDoc): string {
    const raw = decryptUtf8(card.secureData);
    const parsed = JSON.parse(raw);
    return parsed.pan.replace(/\D/g, '');
  }
}

export const cardsService = new CardsService();
