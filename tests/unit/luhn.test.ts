import { isValidLuhn, inferCardBrand, maskPanDigits } from '../../src/utils/luhn';

describe('Luhn Card Utility Tests', () => {
  describe('isValidLuhn', () => {
    it('should validate valid card numbers', () => {
      // Valid Visa card
      expect(isValidLuhn('4242424242424242')).toBe(true);
    });

    it('should reject invalid card numbers', () => {
      expect(isValidLuhn('49927398717')).toBe(false);
    });
  });

  describe('inferCardBrand', () => {
    it('should infer visa', () => {
      expect(inferCardBrand('4111222233334444')).toBe('visa');
    });

    it('should infer mastercard', () => {
      expect(inferCardBrand('5111222233334444')).toBe('mastercard');
    });

    it('should infer amex', () => {
      expect(inferCardBrand('371122223333444')).toBe('amex');
    });

    it('should return unknown for others', () => {
      expect(inferCardBrand('1234567890123456')).toBe('unknown');
    });
  });

  describe('maskPanDigits', () => {
    it('should mask PAN correctly', () => {
      expect(maskPanDigits('4111222233334444')).toBe('************4444');
    });

    it('should handle short card numbers', () => {
      expect(maskPanDigits('123')).toBe('****');
    });
  });
});
