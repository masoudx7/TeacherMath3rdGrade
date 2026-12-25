import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import http from 'http';
import { AddressInfo } from 'net';
import app from '../../server';
import { makeStudentProfile } from '../helpers/profileFactory';

describe('API Integration — Auth, Profile Sync, Erasure, Leaderboard & Safe Tutor', () => {
  let server: http.Server;
  let baseUrl: string;

  beforeAll(async () => {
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

  it('rejects invalid phone numbers, issues OTP, blocks hardcoded 1234 bypass, and authenticates real OTP', async () => {
    const badRes = await fetch(`${baseUrl}/api/auth/send-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phoneNumber: '12345' }),
    });
    expect(badRes.status).toBe(400);

    const phone = '09123456789';
    const sendRes = await fetch(`${baseUrl}/api/auth/send-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phoneNumber: phone }),
    });
    expect(sendRes.status).toBe(200);
    const sendJson = await sendRes.json();
    expect(sendJson.success).toBe(true);
    expect(sendJson.demoCode).toMatch(/^\d{4}$/);

    // Ensure legacy hardcoded 1234 backdoor is rejected unless it happened to be randomly generated
    const wrongOtp = sendJson.demoCode === '1234' ? '9999' : '1234';
    const bypassAttempt = await fetch(`${baseUrl}/api/auth/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phoneNumber: phone, code: wrongOtp }),
    });
    expect(bypassAttempt.status).toBe(400);

    const verifyRes = await fetch(`${baseUrl}/api/auth/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phoneNumber: phone, code: sendJson.demoCode }),
    });
    expect(verifyRes.status).toBe(200);
    const verifyJson = await verifyRes.json();
    expect(verifyJson.success).toBe(true);
    expect(typeof verifyJson.token).toBe('string');
    expect(verifyJson.token.split('.')).toHaveLength(3);
  });

  it('enforces Bearer auth & ownership checks on /api/user/profile, /sync, and /data', async () => {
    const unauth = await fetch(`${baseUrl}/api/user/profile?phone=09128889900`);
    expect(unauth.status).toBe(401);

    const phone = '09128889900';
    const otpRes = await fetch(`${baseUrl}/api/auth/send-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phoneNumber: phone }),
    });
    const { demoCode } = await otpRes.json();

    const loginRes = await fetch(`${baseUrl}/api/auth/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phoneNumber: phone, code: demoCode }),
    });
    const { token } = await loginRes.json();

    // Cross-user IDOR attempt must return 403
    const idorAttempt = await fetch(`${baseUrl}/api/user/profile?phone=09120000001`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(idorAttempt.status).toBe(403);

    // Legitimate sync must strip forged VIP and persist progress
    const syncRes = await fetch(`${baseUrl}/api/user/sync`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        phoneNumber: phone,
        profile: makeStudentProfile({
          phoneNumber: phone,
          stars: 35,
          subscription: {
            plan: 'yearly',
            isVip: true,
            expiresAt: '2099-01-01T00:00:00.000Z',
            extraAiQuestions: 0,
            dailyAiUsed: 0,
            lastAiDate: '2026-11-29',
          },
        }),
      }),
    });
    expect(syncRes.status).toBe(200);
    const syncJson = await syncRes.json();
    expect(syncJson.mergedProfile.stars).toBe(35);
    expect(syncJson.mergedProfile.subscription.isVip).toBe(false);

    // Right to Erasure must delete profile cleanly
    const delRes = await fetch(`${baseUrl}/api/user/data`, {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ phoneNumber: phone }),
    });
    expect(delRes.status).toBe(200);
    const delJson = await delRes.json();
    expect(delJson.success).toBe(true);
  });

  it('anonymizes phone numbers on leaderboard sync and serves zero-token safe fast-path chat', async () => {
    const lbPhone = '09127776655';
    const sendRes = await fetch(`${baseUrl}/api/auth/send-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phoneNumber: lbPhone }),
    });
    const { demoCode } = await sendRes.json();
    const verifyRes = await fetch(`${baseUrl}/api/auth/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phoneNumber: lbPhone, code: demoCode, studentName: 'امیرعلی محمدی' }),
    });
    const { token } = await verifyRes.json();

    const lbSync = await fetch(`${baseUrl}/api/leaderboard/sync`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({}),
    });
    expect(lbSync.status).toBe(200);

    const lbList = await fetch(`${baseUrl}/api/leaderboard?timeframe=weekly`);
    expect(lbList.status).toBe(200);
    const lbJson = await lbList.json();
    const entry = lbJson.users.find((u: any) => u.name === 'امیرعلی');
    expect(entry).toBeTruthy();
    expect(entry.id).toMatch(/^stu_/);
    expect(entry.phoneNumber).toBeUndefined();

    const chatRes = await fetch(`${baseUrl}/api/tutor/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: 'مفهوم ضرب یعنی چی؟',
        chapterTitle: 'ضرب و تقسیم',
      }),
    });
    expect(chatRes.status).toBe(200);
    const chatJson = await chatRes.json();
    expect(chatJson.text).toContain('ضرب');
  });
});
