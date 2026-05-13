import api from './api';

export type LoyaltyHubReward = {
  id: number;
  title: string;
  description: string | null;
  costPoints: number;
  sortOrder: number;
};

export type LoyaltyHubResponse = {
  merchantId: string;
  /** `mainnet` | `testnet` | `devnet` | `localnet` — đồng bộ backend `SUI_NETWORK`. */
  suiNetwork?: string;
  /** Số SUI tối thiểu khi xác minh digest (hiển thị cho khách). */
  suiPaymentFixedSui?: string;
  suiPaymentFixedMist?: string;
  suiTreasuryAddress: string;
  solTreasuryAddress?: string | null;
  loyaltyCustomerPolicyText?: string | null;
  earnRuleVndPerPoint: number;
  loyaltyUiSuiPerPoint: number;
  equivalentSuiUi: number;
  loyaltyDoublePointsActive?: boolean;
  loyaltyDoubleMultiplier?: number;
  referralBonusPoints?: number;
  redeemStaffPinEnabled?: boolean;
  redeemStaffPinThreshold?: number;
  account: {
    phone: string;
    points: number;
    customerName: string | null;
    equivalentSuiUi: number;
  } | null;
  rewards: LoyaltyHubReward[];
};

export async function fetchLoyaltyHub(
  merchantId: string,
  phone?: string | null,
): Promise<LoyaltyHubResponse> {
  const q = phone?.replace(/\s+/g, '').trim();
  const url =
    q && q.length >= 8
      ? `/merchants/${encodeURIComponent(merchantId)}/loyalty-hub?phone=${encodeURIComponent(q)}`
      : `/merchants/${encodeURIComponent(merchantId)}/loyalty-hub`;
  const { data } = await api.get<LoyaltyHubResponse>(url);
  return data;
}

export async function redeemLoyaltyRewardApi(
  merchantId: string,
  body: {
    phone: string;
    customerName?: string;
    rewardId: number;
    staffPin?: string;
  },
): Promise<{
  ok: boolean;
  remainingPoints: number;
  redeemed: { id: number; title: string; costPoints: number };
}> {
  const { data } = await api.post(
    `/merchants/${encodeURIComponent(merchantId)}/loyalty/redeem`,
    body,
  );
  return data as {
    ok: boolean;
    remainingPoints: number;
    redeemed: { id: number; title: string; costPoints: number };
  };
}
