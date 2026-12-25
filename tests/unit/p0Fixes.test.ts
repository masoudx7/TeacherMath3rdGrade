import { describe, it, expect, beforeEach } from 'vitest';
import { sanitizeText, reportStore } from '../../src/services/reportStore';
import { saveMistake, getMistakes, deleteMistakesForUser } from '../../src/utils/mistakeStore';
import { tokenManager } from '../../src/services/tokenManager';
import { isSpeechSynthesisAvailable } from '../../src/utils/speech';

describe('P0 Regression Guards', () => {
  it('hides unavailable TTS speech controls via capability flag', () => {
    expect(isSpeechSynthesisAvailable()).toBe(false);
  });

  it('sanitizes control chars in reportStore without HTML double-escaping plain text', async () => {
    const cleaned = sanitizeText('  سوال <۳ × ۴> \u0000 و /کسر/  ');
    expect(cleaned).toBe('سوال <۳ × ۴>  و /کسر/');

    const saved = await reportStore.saveReport({
      sessionId: 'bad/session:id',
      messageId: 'msg/../123',
      question: '۵ × ۶؟',
      aiResponse: 'پاسخ\u0007 نمونه <x>',
      issueType: 'wrong_calculation',
      explanation: 'توضیح آزمایشی',
      userId: 'p0_test_reporter',
      timestamp: Number.NaN as any,
    });

    expect(saved.id).not.toContain('/');
    expect(saved.id).not.toContain('..');
    expect(saved.aiResponse).toBe('پاسخ نمونه <x>');
    expect(saved.timestamp).toBeGreaterThan(0);
    await reportStore.deleteReport(saved.id);
  });

  it('handles concurrent mistake writes with unique IDs and no lost entries', async () => {
    const userId = 'p0_concurrent_student';
    await deleteMistakesForUser(userId);

    const results = await Promise.all(
      Array.from({ length: 10 }, (_, idx) =>
        saveMistake(userId, {
          userId,
          question: `سوال هم‌زمان ${idx}`,
          userAnswer: '۰',
          correctAnswer: '۱',
        })
      )
    );

    const uniqueIds = new Set(results.map((r) => r.id));
    expect(uniqueIds.size).toBe(10);

    const stored = await getMistakes(userId);
    expect(stored).toHaveLength(10);
    await deleteMistakesForUser(userId);
  });

  it('refunds reserved TokenManager requests without going below zero', async () => {
    const fakeIdentity = {
      userId: null,
      ip: `p0_refund_test_${Date.now()}`,
      trackingKeys: [`ip_p0_refund_test_${Date.now()}`],
      primaryKey: `ip_p0_refund_test_${Date.now()}`,
      maskedKey: 'ip_p0_test',
    };

    const before = await tokenManager.getQuotaStatus(fakeIdentity, null);
    expect(before.requestsUsed).toBe(0);

    const consumed = await tokenManager.checkAndConsumeRequest(fakeIdentity, null, 'tutor_chat');
    expect(consumed.allowed).toBe(true);
    expect(consumed.requestsUsed).toBe(1);

    await tokenManager.refundRequest(fakeIdentity, 'tutor_chat');
    await tokenManager.refundRequest(fakeIdentity, 'tutor_chat'); // extra refund must clamp at 0

    const after = await tokenManager.getQuotaStatus(fakeIdentity, null);
    expect(after.requestsUsed).toBe(0);
  });
});
