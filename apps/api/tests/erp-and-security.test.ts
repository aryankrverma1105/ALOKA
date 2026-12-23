import { describe, it, expect } from 'vitest';
import crypto from 'node:crypto';
import { calculateBomRequirements, isStockDecreaseMovement } from '../src/services/erpCalculations.js';
import { verifyShopifyHmac, signAccessToken, verifyAccessToken, hashPassword, verifyPassword } from '../src/utils/crypto.js';

describe('ALOKA ERP — BOM & Wastage Calculations', () => {
  it('calculates exact required quantities, wastage, shortages, and paise cost rollups', () => {
    const result = calculateBomRequirements({
      items: [
        {
          rawMaterialId: 'rm-alu',
          rawMaterialSku: 'RM-ALU-420',
          rawMaterialName: 'Spun Aluminium Shell',
          quantity: 1,
          wastagePercent: 5,
          unitCostPaise: 100000, // ₹1000
          unitSymbol: 'pcs',
        },
        {
          rawMaterialId: 'rm-led',
          rawMaterialSku: 'RM-LED-27K',
          rawMaterialName: 'LED Module 2700K',
          quantity: 1,
          wastagePercent: 0,
          unitCostPaise: 50000, // ₹500
          unitSymbol: 'pcs',
        },
      ],
      targetQuantity: 10,
      yieldQuantity: 1,
      availableStockByMaterial: new Map([
        ['rm-alu', 8],
        ['rm-led', 20],
      ]),
      laborCostPaise: 20000,
      overheadPaise: 10000,
    });

    expect(result.hasShortage).toBe(true);
    expect(result.materialReady).toBe(false);
    expect(result.requirements[0].requiredQty).toBe(10.5);
    expect(result.requirements[0].shortageQty).toBe(2.5);
    expect(result.requirements[1].shortageQty).toBe(0);
    expect(result.materialCostPaise).toBe(1050000 + 500000);
    expect(result.totalLaborPaise).toBe(200000);
    expect(result.totalOverheadPaise).toBe(100000);
    expect(result.totalEstimatedCostPaise).toBe(1850000);
    expect(result.unitCostEstimatePaise).toBe(185000);
  });

  it('correctly classifies stock-decreasing movements', () => {
    expect(isStockDecreaseMovement('ISSUE')).toBe(true);
    expect(isStockDecreaseMovement('WASTAGE')).toBe(true);
    expect(isStockDecreaseMovement('RECEIPT')).toBe(false);
    expect(isStockDecreaseMovement('PRODUCTION_OUTPUT')).toBe(false);
  });
});

describe('ALOKA Security — Shopify HMAC & Auth Tokens', () => {
  it('verifies valid Shopify HMAC SHA-256 webhook signatures and rejects tampering', () => {
    const secret = 'test_webhook_secret_key';
    const rawBody = Buffer.from(JSON.stringify({ id: 12345, name: '#1001' }), 'utf8');
    const validHmac = crypto.createHmac('sha256', secret).update(rawBody).digest('base64');

    expect(verifyShopifyHmac(rawBody, validHmac, secret)).toBe(true);
    expect(verifyShopifyHmac(rawBody, 'invalid_hmac', secret)).toBe(false);
    expect(verifyShopifyHmac(Buffer.from('{"tampered":true}'), validHmac, secret)).toBe(false);
    expect(verifyShopifyHmac(rawBody, undefined, secret)).toBe(false);
  });

  it('signs and verifies JWT access tokens', () => {
    const token = signAccessToken({ sub: 'user-uuid', email: 'admin@aloka.in', userType: 'ADMIN', roleSlug: 'admin' });
    const decoded = verifyAccessToken(token);
    expect(decoded.sub).toBe('user-uuid');
    expect(decoded.userType).toBe('ADMIN');
  });

  it('hashes and verifies passwords with bcrypt', async () => {
    const hash = await hashPassword('AlokaSecure#2026');
    expect(await verifyPassword('AlokaSecure#2026', hash)).toBe(true);
    expect(await verifyPassword('WrongPassword', hash)).toBe(false);
  });
});
