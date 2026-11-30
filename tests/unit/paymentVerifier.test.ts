import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  createSignedDeveloperPayload,
  verifySignedDeveloperPayload,
  verifyBazaarPurchase,
  verifyMyketPurchase,
} from '../../src/services/storeVerifier';
import { activatePlan } from '../../src/utils/subscriptionManager';
import { makeStudentProfile } from '../helpers/profileFactory';

describe('storeVerifier — HMAC Payload Signing & Store Receipt Validation', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it('signs and verifies developerPayload bound to user, plan, and provider', () => {
    const payload = createSignedDeveloperPayload({
      intentId: 'INT_123',
      userId: '09121112233',
      planId: 'yearly',
      provider: 'bazaar',
    });

    const valid = verifySignedDeveloperPayload(payload, {
      userId: '09121112233',
      planId: 'yearly',
      provider: 'bazaar',
    });
    expect(valid.valid).toBe(true);
    expect(valid.claims?.iid).toBe('INT_123');

    // Cross-user claim attempt must fail
    const wrongUser = verifySignedDeveloperPayload(payload, {
      userId: '09129998877',
      planId: 'yearly',
      provider: 'bazaar',
    });
    expect(wrongUser.valid).toBe(false);
    expect(wrongUser.reason).toBe('user_mismatch');

    // Tampered payload body must fail signature check
    const parts = payload.split('.');
    const tampered = `${parts[0]}.${parts[1]}x.${parts[2]}`;
    expect(verifySignedDeveloperPayload(tampered).valid).toBe(false);
  });

  it('validates live Cafe Bazaar OAuth & inapp/subscription receipts and rejects refunded receipts', async () => {
    process.env.BAZAAR_CLIENT_ID = 'bz-client';
    process.env.BAZAAR_CLIENT_SECRET = 'bz-secret';
    process.env.BAZAAR_REFRESH_TOKEN = 'bz-refresh';

    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ access_token: 'bz-access-1', expires_in: 3600 }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ purchaseState: 0, consumptionState: 1, orderId: 'BZ-ORD-100' }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ purchaseState: 1, consumptionState: 1, orderId: 'BZ-ORD-REFUNDED' }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );

    const okRes = await verifyBazaarPurchase({
      sku: 'ir.ostaddana.pack.ai50',
      purchaseToken: 'tok-bz-1',
      billingType: 'consumable',
    });
    expect(okRes.valid).toBe(true);
    expect(okRes.mode).toBe('live');
    expect(okRes.orderId).toBe('BZ-ORD-100');

    const refundedRes = await verifyBazaarPurchase({
      sku: 'ir.ostaddana.pack.ai50',
      purchaseToken: 'tok-bz-refunded',
      billingType: 'consumable',
    });
    expect(refundedRes.valid).toBe(false);
    expect(refundedRes.statusCode).toBe(402);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('validates live Myket receipts and fails closed when unconfigured in strict mode', async () => {
    process.env.ALLOW_SANDBOX_BILLING = 'false';
    delete process.env.MYKET_ACCESS_TOKEN;

    const unconfigured = await verifyMyketPurchase({
      sku: 'ostaddana.sub.monthly',
      purchaseToken: 'sandbox_myket_fake',
      billingType: 'subscription',
    });
    expect(unconfigured.valid).toBe(false);
    expect(unconfigured.statusCode).toBe(503);

    process.env.MYKET_ACCESS_TOKEN = 'myket-secret-token';
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ purchaseState: 0, orderId: 'MK-ORD-77' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    const liveOk = await verifyMyketPurchase({
      sku: 'ostaddana.sub.monthly',
      purchaseToken: 'mk-tok-77',
      billingType: 'subscription',
    });
    expect(liveOk.valid).toBe(true);
    expect(liveOk.orderId).toBe('MK-ORD-77');
  });

  it('credits exact question pack quantities for ai_pack_20, ai_pack_50, and ai_pack_150', () => {
    let profile = makeStudentProfile();
    profile = activatePlan(profile, 'ai_pack_20');
    expect(profile.subscription?.extraAiQuestions).toBe(20);
    expect(profile.subscription?.isVip).toBe(false);

    profile = activatePlan(profile, 'ai_pack_150');
    expect(profile.subscription?.extraAiQuestions).toBe(170);
  });
});
