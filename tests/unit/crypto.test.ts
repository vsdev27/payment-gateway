import { encryptUtf8, decryptUtf8 } from '../../src/utils/crypto';

describe('Card Encryption Tests', () => {
  it('should encrypt and decrypt a plaintext string correctly', () => {
    const rawPan = '4111222233334444';
    const payload = JSON.stringify({ pan: rawPan });
    
    const encrypted = encryptUtf8(payload);
    expect(encrypted).toBeDefined();
    expect(encrypted).not.toEqual(payload);

    const decrypted = decryptUtf8(encrypted);
    expect(decrypted).toEqual(payload);
    expect(JSON.parse(decrypted).pan).toEqual(rawPan);
  });
});
