import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import http from 'http';
import { AddressInfo } from 'net';
import app from '../../server';

describe('API Security & Child Privacy Audit Verification', () => {
  let server: http.Server;
  let baseUrl: string;

  async function loginStudent(phoneNumber: string, studentName = 'دانش‌آموز تست'): Promise<string> {
    const sendRes = await fetch(`${baseUrl}/api/auth/send-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phoneNumber }),
    });
    expect(sendRes.status).toBe(200);
    const { demoCode } = await sendRes.json();

    const verifyRes = await fetch(`${baseUrl}/api/auth/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phoneNumber, code: demoCode, studentName }),
    });
    expect(verifyRes.status).toBe(200);
    const json = await verifyRes.json();
    return json.token;
  }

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

  it('sets child-safe HTTP security headers while preserving iframe compatibility', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    expect(res.status).toBe(200);
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
    expect(res.headers.get('permissions-policy')).toContain('geolocation=()');
    expect(res.headers.get('x-powered-by')).toBeNull();
    expect(res.headers.get('x-frame-options')).toBeNull();
  });

  it('prevents unauthenticated AI VIP quota spoofing via x-user-id / body phoneNumber', async () => {
    const vipPhone = '09121112233';
    const vipToken = await loginStudent(vipPhone, 'قهرمان ریاضی');

    // Grant VIP legitimately in sandbox mode
    const purchaseRes = await fetch(`${baseUrl}/api/subscription/purchase`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${vipToken}`,
      },
      body: JSON.stringify({
        planId: 'monthly',
        platform: 'manual',
        gatewayRefId: `audit_vip_${Date.now()}`,
      }),
    });
    expect(purchaseRes.status).toBe(200);

    // Authenticated request sees VIP quota
    const authStatusRes = await fetch(`${baseUrl}/api/token-manager/status`, {
      headers: { Authorization: `Bearer ${vipToken}` },
    });
    expect(authStatusRes.status).toBe(200);
    const authStatus = await authStatusRes.json();
    expect(authStatus.isVip).toBe(true);

    // Spoofed unauthenticated header must NOT inherit VIP status
    const spoofStatusRes = await fetch(`${baseUrl}/api/token-manager/status`, {
      headers: { 'x-user-id': vipPhone },
    });
    expect(spoofStatusRes.status).toBe(200);
    const spoofStatus = await spoofStatusRes.json();
    expect(spoofStatus.isVip).toBe(false);
  });

  it('protects /api/user/mistakes endpoints with JWT auth and owner isolation', async () => {
    const ownerPhone = '09122223344';
    const otherPhone = '09124445566';

    const unauthRes = await fetch(`${baseUrl}/api/user/mistakes/${ownerPhone}`);
    expect(unauthRes.status).toBe(401);

    const ownerToken = await loginStudent(ownerPhone, 'مالک دفترچه');
    const otherToken = await loginStudent(otherPhone, 'کاربر دیگر');

    const crossRead = await fetch(`${baseUrl}/api/user/mistakes/${ownerPhone}`, {
      headers: { Authorization: `Bearer ${otherToken}` },
    });
    expect(crossRead.status).toBe(403);

    const saveRes = await fetch(`${baseUrl}/api/user/mistakes`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${ownerToken}`,
      },
      body: JSON.stringify({
        userId: ownerPhone,
        mistake: {
          id: 'mstk_audit_1',
          chapterId: 'fractions',
          question: '۱/۲ بزرگ‌تر است یا ۱/۴؟',
          wrongAnswer: '۱/۴',
          correctAnswer: '۱/۲',
          explanation: 'هر چه مخرج کوچک‌تر باشد، هر تکه بزرگ‌تر است.',
        },
      }),
    });
    expect(saveRes.status).toBe(200);

    const crossResolve = await fetch(`${baseUrl}/api/user/mistakes/resolve`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${otherToken}`,
      },
      body: JSON.stringify({ userId: ownerPhone, mistakeId: 'mstk_audit_1' }),
    });
    expect(crossResolve.status).toBe(403);
  });

  it('keeps /api/tutor/solve-image disabled to prevent costly OCR abuse', async () => {
    const res = await fetch(`${baseUrl}/api/tutor/solve-image`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ imageBase64: 'data:image/png;base64,iVBORw0KGgo=' }),
    });
    expect(res.status).toBe(404);
  });

  it('requires auth for leaderboard sync and question flag and ignores spoofed scores', async () => {
    const unauthLb = await fetch(`${baseUrl}/api/leaderboard/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: 'attacker', name: 'هکر', stars: 99999 }),
    });
    expect(unauthLb.status).toBe(401);

    const unauthFlag = await fetch(`${baseUrl}/api/questions/pat_e1/flag`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason: 'spam' }),
    });
    expect(unauthFlag.status).toBe(401);

    const phone = '09127778899';
    const token = await loginStudent(phone, 'سارا احمدی');
    const authLb = await fetch(`${baseUrl}/api/leaderboard/sync`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ userId: 'spoofed', name: 'جعلی', stars: 999999 }),
    });
    expect(authLb.status).toBe(200);
    const lbData = await authLb.json();
    expect(lbData.entry.stars).toBe(0);
    expect(lbData.entry.name).toBe('سارا');
    expect(lbData.publicBoardId).toMatch(/^stu_/);
  });

  it('immediately revokes session JWT on POST /api/auth/logout', async () => {
    const phone = '09125556677';
    const token = await loginStudent(phone, 'دانش‌آموز خروج');

    const beforeLogout = await fetch(`${baseUrl}/api/user/profile`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(beforeLogout.status).toBe(200);

    const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(logoutRes.status).toBe(200);

    const afterLogout = await fetch(`${baseUrl}/api/user/profile`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(afterLogout.status).toBe(401);
  });

  it('executes complete Right-to-be-Forgotten across profile, mistakes, payments, reports & active JWTs', async () => {
    const phone = '09126667788';
    const token = await loginStudent(phone, 'سارا');

    // Create mistake, sandbox purchase, and report for this user
    await fetch(`${baseUrl}/api/user/mistakes`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        userId: phone,
        mistake: {
          id: 'mstk_forget_1',
          chapterId: 'patterns',
          question: 'الگوی ۲، ۴، ۶، ...؟',
          wrongAnswer: '۷',
          correctAnswer: '۸',
          explanation: 'دو تا دو تا اضافه می‌شود.',
        },
      }),
    });

    await fetch(`${baseUrl}/api/subscription/purchase`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        planId: 'monthly',
        platform: 'manual',
        gatewayRefId: `forget_ref_${Date.now()}`,
      }),
    });

    await fetch(`${baseUrl}/api/report`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: phone,
        question: 'سوال تستی',
        aiAnswer: 'پاسخ تستی',
        issueType: 'irrelevant',
      }),
    });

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
    expect(delJson.deletedScope).toEqual(
      expect.arrayContaining(['profile', 'mistakes', 'payment_history', 'reports', 'sessions'])
    );

    // Existing token must now be invalid immediately
    const postDeleteProfileRes = await fetch(`${baseUrl}/api/user/profile`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(postDeleteProfileRes.status).toBe(401);

    // Even if user logs back in later, mistakes & payment history must have been wiped
    const freshToken = await loginStudent(phone, 'سارا');
    const mistakesAfter = await fetch(`${baseUrl}/api/user/mistakes/${phone}`, {
      headers: { Authorization: `Bearer ${freshToken}` },
    });
    expect(mistakesAfter.status).toBe(200);
    const mistakesJson = await mistakesAfter.json();
    expect(mistakesJson.mistakes).toEqual([]);

    const historyAfter = await fetch(`${baseUrl}/api/payments/history`, {
      headers: { Authorization: `Bearer ${freshToken}` },
    });
    expect(historyAfter.status).toBe(200);
    const historyJson = await historyAfter.json();
    expect(historyJson.transactions).toEqual([]);
  });
});
