import { BillingType, StudentProfile, SubscriptionPlanId } from '../../types';

export type PaymentProviderId = 'bazaar' | 'myket' | 'zarinpal' | 'manual';

export interface StoreGatewayAvailability {
  isNativeAndroid: boolean;
  bazaarInstalled: boolean;
  bazaarBillingSupported: boolean;
  myketInstalled: boolean;
  myketBillingSupported: boolean;
  bazaarServerConfigured: boolean;
  myketServerConfigured: boolean;
  zarinpalServerConfigured: boolean;
  sandboxBillingAllowed: boolean;
  recommendedProvider: PaymentProviderId;
}

export interface PendingPurchaseReceipt {
  id: string;
  provider: 'bazaar' | 'myket';
  planId?: SubscriptionPlanId;
  sku: string;
  purchaseToken: string;
  orderId?: string;
  developerPayload?: string;
  billingType?: BillingType;
  createdAt: string;
}

export interface CreatePurchaseResult {
  status:
    | 'verified'
    | 'redirect_ready'
    | 'sandbox_ready'
    | 'fallback_required'
    | 'canceled'
    | 'pending_manual'
    | 'error';
  provider: PaymentProviderId;
  sku?: string;
  intentId?: string;
  authority?: string;
  redirectUrl?: string;
  fallbackProvider?: PaymentProviderId;
  profile?: StudentProfile;
  message?: string;
  errorCode?: string;
}

export interface VerifyPurchasePayload {
  provider: PaymentProviderId;
  planId?: SubscriptionPlanId;
  sku?: string;
  purchaseToken?: string;
  authority?: string;
  developerPayload?: string;
  intentId?: string;
}

export interface VerifyPurchaseResult {
  success: boolean;
  alreadyProcessed?: boolean;
  planId?: string;
  profile?: StudentProfile;
  error?: string;
}

export interface PaymentProvider {
  id: PaymentProviderId;
  createPurchase(
    planId: SubscriptionPlanId,
    userId: string,
    couponCode?: string
  ): Promise<CreatePurchaseResult>;
  verifyPurchase(payload: VerifyPurchasePayload): Promise<VerifyPurchaseResult>;
}
