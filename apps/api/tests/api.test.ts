import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';

const app = createApp();

describe('ALOKA API HTTP Integration', () => {
  it('GET /api/v1/health returns structured service status', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.service).toBe('ALOKA API');
    expect(res.body.data.status).toBe('ok');
  });

  it('GET /api/v1/openapi.json returns OpenAPI 3.1 specification', async () => {
    const res = await request(app).get('/api/v1/openapi.json');
    expect(res.status).toBe(200);
    expect(res.body.openapi).toBe('3.1.0');
    expect(res.body.info.title).toBe('ALOKA Platform API');
  });

  it('POST /api/v1/shopify-webhooks/orders-create rejects unverified HMAC signature', async () => {
    const res = await request(app)
      .post('/api/v1/shopify-webhooks/orders-create')
      .set('x-shopify-hmac-sha256', 'forged_signature')
      .send({ id: 999 });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_WEBHOOK_HMAC');
  });

  it('Protected ERP endpoint denies unauthenticated requests', async () => {
    const res = await request(app).get('/api/v1/manufacturing/dashboard');
    expect(res.status).toBe(401);
  });

  it('Staff endpoint denies unauthenticated requests', async () => {
    const res = await request(app).get('/api/v1/staff');
    expect(res.status).toBe(401);
  });
});
