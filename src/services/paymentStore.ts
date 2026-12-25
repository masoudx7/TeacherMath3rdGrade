/**
 * Server-Side Payment Intent & Verified Transaction Ledger
 * پشتیبانی همزمان از Vercel KV و حافظه داخلی (با محافظت کامل در برابر تکرار تراکنش و Replay)
 */

import crypto from 'crypto';
import { BillingType, SubscriptionPlanId } from '../types';
import { loadLocalStore, saveLocalStore } from './localPersistence';

export type PaymentGatewayId = 'bazaar' | 'myket' | 'zarinpal' | 'manual';

export interface PaymentIntentRecord {
  intentId: string;
  userId: string;
  planId: SubscriptionPlanId;
  billingType: BillingType;
  provider: PaymentGatewayId;
  sku: string;
  couponCode?: string;
  originalPriceToman: number;
  discountToman: number;
  finalPriceToman: number;
  finalPriceRial: number;
  developerPayload: string;
  authority?: string;
  status: 'created' | 'completed' | 'failed' | 'expired';
  createdAt: string;
  expiresAt: string;
}

export interface VerifiedTransactionRecord {
  transactionId: string;
  receiptKey: string;
  intentId?: string;
  provider: PaymentGatewayId;
  userId: string;
  planId: SubscriptionPlanId;
  sku: string;
  purchaseToken?: string;
  orderId?: string;
  gatewayRefId?: string;
  amountToman: number;
  amountRial: number;
  verifiedAt: string;
  consumed: boolean;
  mode: 'live' | 'sandbox';
}

const INTENT_TTL_SECONDS = 60 * 60 * 2; // 2 hours

function isKvAvailable(): boolean {
  return Boolean(process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN);
}

async function kvGet<T>(key: string): Promise<T | null> {
  if (!isKvAvailable()) return null;
  try {
    const res = await fetch(`${process.env.KV_REST_API_URL}/get/${encodeURIComponent(key)}`, {
      headers: { Authorization: `Bearer ${process.env.KV_REST_API_TOKEN}` },
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data || !data.result) return null;
    return typeof data.result === 'string' ? JSON.parse(data.result) : data.result;
  } catch (err) {
    console.warn('[PaymentStore] KV get failed, falling back to memory:', err);
    return null;
  }
}

async function kvSet(key: string, value: unknown, exSeconds?: number): Promise<void> {
  if (!isKvAvailable()) return;
  try {
    const suffix = exSeconds ? `?EX=${exSeconds}` : '';
    await fetch(`${process.env.KV_REST_API_URL}/set/${encodeURIComponent(key)}${suffix}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.KV_REST_API_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(value),
    });
  } catch (err) {
    console.warn('[PaymentStore] KV set failed, falling back to memory:', err);
  }
}

export function buildReceiptKey(provider: PaymentGatewayId, tokenOrRef: string): string {
  const hash = crypto.createHash('sha256').update(`${provider}:${tokenOrRef.trim()}`).digest('hex');
  return `${provider}:${hash}`;
}

interface PersistedPaymentsSnapshot {
  intents: [string, PaymentIntentRecord][];
  authorityIndex: [string, string][];
  transactionsByReceipt: [string, VerifiedTransactionRecord][];
  userHistory: [string, VerifiedTransactionRecord[]][];
}

class MemoryOrKvPaymentStore {
  private intents: Map<string, PaymentIntentRecord>;
  private authorityIndex: Map<string, string>;
  private transactionsByReceipt: Map<string, VerifiedTransactionRecord>;
  private userHistory: Map<string, VerifiedTransactionRecord[]>;

  constructor() {
    const snap = loadLocalStore<PersistedPaymentsSnapshot>('payments', {
      intents: [],
      authorityIndex: [],
      transactionsByReceipt: [],
      userHistory: [],
    });
    this.intents = new Map(snap.intents || []);
    this.authorityIndex = new Map(snap.authorityIndex || []);
    this.transactionsByReceipt = new Map(snap.transactionsByReceipt || []);
    this.userHistory = new Map(snap.userHistory || []);
  }

  private persist(): void {
    saveLocalStore('payments', {
      intents: Array.from(this.intents.entries()),
      authorityIndex: Array.from(this.authorityIndex.entries()),
      transactionsByReceipt: Array.from(this.transactionsByReceipt.entries()),
      userHistory: Array.from(this.userHistory.entries()),
    });
  }

  async saveIntent(intent: PaymentIntentRecord): Promise<void> {
    this.intents.set(intent.intentId, intent);
    await kvSet(`pay:intent:${intent.intentId}`, intent, INTENT_TTL_SECONDS);

    if (intent.authority) {
      this.authorityIndex.set(intent.authority, intent.intentId);
      await kvSet(`pay:auth:${intent.authority}`, intent.intentId, INTENT_TTL_SECONDS);
    }
    this.persist();
  }

  async getIntent(intentId: string): Promise<PaymentIntentRecord | null> {
    const clean = intentId.trim();
    const remote = await kvGet<PaymentIntentRecord>(`pay:intent:${clean}`);
    if (remote) {
      this.intents.set(clean, remote);
      return remote;
    }
    return this.intents.get(clean) || null;
  }

  async getIntentByAuthority(authority: string): Promise<PaymentIntentRecord | null> {
    const clean = authority.trim();
    const remoteIntentId = await kvGet<string>(`pay:auth:${clean}`);
    const intentId = remoteIntentId || this.authorityIndex.get(clean);
    if (!intentId) return null;
    return this.getIntent(intentId);
  }

  async markIntentStatus(intentId: string, status: PaymentIntentRecord['status']): Promise<void> {
    const existing = await this.getIntent(intentId);
    if (!existing) return;
    existing.status = status;
    await this.saveIntent(existing);
  }

  async getVerifiedByReceiptKey(receiptKey: string): Promise<VerifiedTransactionRecord | null> {
    const remote = await kvGet<VerifiedTransactionRecord>(`pay:receipt:${receiptKey}`);
    if (remote) {
      this.transactionsByReceipt.set(receiptKey, remote);
      return remote;
    }
    return this.transactionsByReceipt.get(receiptKey) || null;
  }

  async saveVerifiedTransaction(tx: VerifiedTransactionRecord): Promise<void> {
    this.transactionsByReceipt.set(tx.receiptKey, tx);
    await kvSet(`pay:receipt:${tx.receiptKey}`, tx);

    const existingList = await this.getUserTransactions(tx.userId);
    const updatedList = [tx, ...existingList.filter((item) => item.transactionId !== tx.transactionId)].slice(0, 30);
    this.userHistory.set(tx.userId, updatedList);
    await kvSet(`pay:user_txns:${tx.userId}`, updatedList);
    this.persist();
  }

  async getUserTransactions(userId: string): Promise<VerifiedTransactionRecord[]> {
    const clean = userId.trim();
    const remote = await kvGet<VerifiedTransactionRecord[]>(`pay:user_txns:${clean}`);
    if (Array.isArray(remote)) {
      this.userHistory.set(clean, remote);
      return remote;
    }
    return this.userHistory.get(clean) || [];
  }

  async deleteUserPaymentData(userId: string): Promise<void> {
    const clean = userId.trim();
    if (!clean) return;
    this.userHistory.delete(clean);

    for (const [id, intent] of this.intents.entries()) {
      if (intent.userId === clean) {
        this.intents.delete(id);
      }
    }

    for (const [key, tx] of this.transactionsByReceipt.entries()) {
      if (tx.userId === clean) {
        this.transactionsByReceipt.set(key, {
          ...tx,
          userId: 'erased_user',
        });
      }
    }

    if (isKvAvailable()) {
      const delKeys = [`pay:user_txns:${clean}`];
      const results = await Promise.all(
        delKeys.map((k) =>
          fetch(`${process.env.KV_REST_API_URL}/del/${encodeURIComponent(k)}`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${process.env.KV_REST_API_TOKEN}` },
          })
        )
      );
      for (const res of results) {
        if (!res.ok) {
          throw new Error(`Failed to delete payment data from KV (HTTP ${res.status})`);
        }
      }
    }
    this.persist();
  }

  clearMemory(): void {
    this.intents.clear();
    this.authorityIndex.clear();
    this.transactionsByReceipt.clear();
    this.userHistory.clear();
    this.persist();
  }
}

export const paymentStore = new MemoryOrKvPaymentStore();
