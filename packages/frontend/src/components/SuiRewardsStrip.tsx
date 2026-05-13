import React, { useEffect, useState } from 'react';
import { Sparkles, Wallet, Gift } from 'lucide-react';
import { fetchLoyaltyHub, type LoyaltyHubResponse } from '../lib/loyaltyHub';
import { SuiLoyaltyRedeemModal } from './SuiLoyaltyRedeemModal';

type Props = {
  merchantId: string;
  className?: string;
};

/**
 * Thanh Sui Rewards cho khách — hiển thị trên menu / trang bàn.
 */
export const SuiRewardsStrip: React.FC<Props> = ({ merchantId, className = '' }) => {
  const [hub, setHub] = useState<LoyaltyHubResponse | null>(null);
  const [redeemOpen, setRedeemOpen] = useState(false);

  useEffect(() => {
    if (!merchantId) return;
    const phone = (localStorage.getItem('guest_phone') || '').trim();
    let cancelled = false;
    void (async () => {
      try {
        const data = await fetchLoyaltyHub(
          merchantId,
          phone.replace(/\D/g, '').length >= 8 ? phone : undefined,
        );
        if (!cancelled) setHub(data);
      } catch {
        if (!cancelled) setHub(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [merchantId]);

  return (
    <>
      <div
        className={`rounded-2xl border border-violet-200/90 bg-gradient-to-r from-violet-600 via-indigo-600 to-violet-700 text-white shadow-lg overflow-hidden ${className}`}
      >
        <div className="px-4 py-3 flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-white/15 flex items-center justify-center shrink-0 ring-2 ring-white/20">
            <Wallet className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-black uppercase tracking-[0.18em] text-violet-100 flex items-center gap-1">
              <Sparkles className="w-3 h-3" /> Sui Rewards
            </p>
            <p className="text-sm font-black leading-tight mt-0.5 truncate">
              Tích điểm · Thanh toán SUI · Đổi quà
              {hub?.loyaltyDoublePointsActive ? (
                <span className="ml-1 text-amber-200 text-[11px] font-black">
                  (x{hub.loyaltyDoubleMultiplier ?? 2} điểm)
                </span>
              ) : null}
            </p>
            {hub?.loyaltyCustomerPolicyText?.trim() ? (
              <p className="text-[10px] font-semibold text-violet-100/95 mt-1 line-clamp-2 leading-snug">
                {hub.loyaltyCustomerPolicyText.trim()}
              </p>
            ) : null}
            {hub?.account ? (
              <p className="text-[11px] font-bold text-violet-100 mt-1">
                {hub.account.points.toLocaleString('vi-VN')} điểm
                {hub.account.equivalentSuiUi != null ? ` · ~${hub.account.equivalentSuiUi} SUI (UI)` : ''}
              </p>
            ) : (
              <p className="text-[11px] font-semibold text-violet-100/90 mt-1 leading-snug">
                Nhập SĐT khi đặt món để nhận điểm — mở Slush (mạng {hub?.suiNetwork ?? 'testnet'}) để thanh toán
                on-chain.
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => setRedeemOpen(true)}
            className="shrink-0 flex flex-col items-center justify-center gap-0.5 rounded-xl bg-white/20 hover:bg-white/30 px-3 py-2 text-[10px] font-black uppercase tracking-wide ring-1 ring-white/30"
          >
            <Gift className="w-4 h-4" />
            Đổi quà
          </button>
        </div>
      </div>

      <SuiLoyaltyRedeemModal
        open={redeemOpen}
        onClose={() => setRedeemOpen(false)}
        merchantId={merchantId}
        initialPhone={localStorage.getItem('guest_phone') || undefined}
        onRedeemed={() => {
          void (async () => {
            try {
              const phone = (localStorage.getItem('guest_phone') || '').trim();
              setHub(
                await fetchLoyaltyHub(
                  merchantId,
                  phone.replace(/\D/g, '').length >= 8 ? phone : undefined,
                ),
              );
            } catch {
              /* ignore */
            }
          })();
        }}
      />
    </>
  );
};
