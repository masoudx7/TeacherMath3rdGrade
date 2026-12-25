import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import http from 'http';
import { AddressInfo } from 'net';
import app from '../../server';
import { paymentStore } from '../../src/services/paymentStore';

async function authenticateTestUser(baseUrl: string, phone: string): Promise<string> {
  const sendRes = await fetch(`${baseUrl}/api/auth/send-otp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phoneNumber: phone }),
  });
  const { demoCode } = await sendRes.json();

  const verifyRes = await fetch(`${baseUrl}/api/auth/verify-otp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phoneNumber: phone, code: demoCode }),
  });
  const { token } = await verifyRes.json();
  return token;
}

describe('API Integration — Cafe Bazaar, Myket & Zarinpal Payment Verification', () => {
  let server: http.Server;
  let baseUrl: string;

  beforeAll(async () => {
    process.env.ALLOW_SANDBOX_BILLING = 'true';
    await new Promise<void>((resolve) => {
      server = http.createServer(app);
      server.listen(0, '127.0.0.1', () => {
        const addr = server.address() as AddressInfo;
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  });

  beforeEach(() => {
    paymentStore.clearMemory();
  });

  it('exposes plans + gateway status and enforces Bearer auth on payment intent/verify/history', async () => {
    const plansRes = await fetch(`${baseUrl}/api/subscription/plans`);
    expect(plansRes.status).toBe(200);
    const plansJson = await plansRes.json();
    expect(plansJson.plans.length).toBeGreaterThanOrEqual(6);
    expect(plansJson.plans.some((p: any) => p.id === 'ai_pack_20')).toBe(true);
    expect(plansJson.plans.some((p: any) => p.id === 'ai_pack_150')).toBe(true);

    const unauthIntent = await fetch(`${baseUrl}/api/payments/intent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ planId: 'yearly', provider: 'bazaar' }),
    });
    expect(unauthIntent.status).toBe(401);
  });

  it('creates signed Bazaar intent with server-calculated coupon discount, verifies once, and blocks replay across accounts', async () => {
    const tokenUserA = await authenticateTestUser(baseUrl, '09121001001');
    const tokenUserB = await authenticateTestUser(baseUrl, '09122002002');

    // 1. User A creates intent for ai_pack_50 with BAZAAR 20% coupon
    const intentRes = await fetch(`${baseUrl}/api/payments/intent`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenUserA}`,
      },
      body: JSON.stringify({
        planId: 'ai_pack_50',
        provider: 'bazaar',
        couponCode: 'BAZAAR',
      }),
    });
    expect(intentRes.status).toBe(200);
    const intentJson = await intentRes.json();
    expect(intentJson.sku).toBe('ir.ostaddana.pack.ai50');
    expect(intentJson.amountToman).toBe(76000); // 95,000 - 20% = 76,000
    expect(intentJson.amountRial).toBe(760000);
    expect(intentJson.developerPayload).toMatch(/^od1\./);

    // 2. Verify purchase token -> credits +50 questions
    const receiptToken = 'sandbox_bazaar_tok_unique_001';
    const verifyRes = await fetch(`${baseUrl}/api/payments/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenUserA}`,
      },
      body: JSON.stringify({
        provider: 'bazaar',
        planId: 'ai_pack_50',
        sku: intentJson.sku,
        purchaseToken: receiptToken,
        developerPayload: intentJson.developerPayload,
        intentId: intentJson.intentId,
      }),
    });
    expect(verifyRes.status).toBe(200);
    const verifyJson = await verifyRes.json();
    expect(verifyJson.success).toBe(true);
    expect(verifyJson.alreadyProcessed).toBe(false);
    expect(verifyJson.subscription.extraAiQuestions).toBe(50);

    // 3. Idempotent replay by SAME User A must NOT double-credit (+50 remains +50)
    const replaySameUser = await fetch(`${baseUrl}/api/payments/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenUserA}`,
      },
      body: JSON.stringify({
        provider: 'bazaar',
        planId: 'ai_pack_50',
        purchaseToken: receiptToken,
        developerPayload: intentJson.developerPayload,
      }),
    });
    expect(replaySameUser.status).toBe(200);
    const replayJson = await replaySameUser.json();
    expect(replayJson.alreadyProcessed).toBe(true);
    expect(replayJson.subscription.extraAiQuestions).toBe(50);

    // 4. Hijack/replay attempt by User B with User A's payload or token must be rejected (403/409)
    const crossUserAttempt = await fetch(`${baseUrl}/api/payments/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenUserB}`,
      },
      body: JSON.stringify({
        provider: 'bazaar',
        planId: 'ai_pack_50',
        purchaseToken: receiptToken,
      }),
    });
    expect(crossUserAttempt.status).toBe(409);

    // 4b. New unverified purchase token without developerPayload or intentId must be rejected (400)
    const missingPayloadAttempt = await fetch(`${baseUrl}/api/payments/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenUserB}`,
      },
      body: JSON.stringify({
        provider: 'bazaar',
        planId: 'ai_pack_50',
        purchaseToken: 'sandbox_bazaar_tok_missing_payload_999',
      }),
    });
    expect(missingPayloadAttempt.status).toBe(400);

    // 5. History returns verified order for User A
    const historyRes = await fetch(`${baseUrl}/api/payments/history`, {
      headers: { Authorization: `Bearer ${tokenUserA}` },
    });
    expect(historyRes.status).toBe(200);
    const historyJson = await historyRes.json();
    expect(historyJson.transactions).toHaveLength(1);
    expect(historyJson.transactions[0].amountToman).toBe(76000);
  });

  it('supports Myket restore purchases and Zarinpal sandbox callback verification end-to-end', async () => {
    const token = await authenticateTestUser(baseUrl, '09123003003');

    // Restore a Myket quarterly subscription
    const restoreRes = await fetch(`${baseUrl}/api/payments/restore`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        purchases: [
          {
            provider: 'myket',
            sku: 'ostaddana.sub.quarterly',
            purchaseToken: 'sandbox_myket_restore_90d',
          },
        ],
      }),
    });
    expect(restoreRes.status).toBe(200);
    const restoreJson = await restoreRes.json();
    expect(restoreJson.restoredCount).toBe(1);
    expect(restoreJson.subscription.isVip).toBe(true);
    expect(restoreJson.subscription.plan).toBe('quarterly');

    // Create Zarinpal intent for ai_pack_150 & complete callback
    const zpIntentRes = await fetch(`${baseUrl}/api/payments/intent`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        planId: 'ai_pack_150',
        provider: 'zarinpal',
      }),
    });
    expect(zpIntentRes.status).toBe(200);
    const zpIntent = await zpIntentRes.json();
    expect(zpIntent.authority).toMatch(/^A000/);

    const cbRes = await fetch(
      `${baseUrl}/api/payments/zarinpal/callback?Authority=${encodeURIComponent(zpIntent.authority)}&Status=OK`
    );
    expect(cbRes.status).toBe(200);
    const html = await cbRes.text();
    expect(html).toContain('پرداخت با موفقیت انجام شد');

    // Check profile reflects both VIP + 150 credits
    const profileRes = await fetch(`${baseUrl}/api/user/profile?phone=09123003003`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const profileJson = await profileRes.json();
    expect(profileJson.profile.subscription.isVip).toBe(true);
    expect(profileJson.profile.subscription.extraAiQuestions).toBe(150);
  });
});
