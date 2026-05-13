import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Gift, Loader2, Sparkles } from 'lucide-react';
import { Button, Dialog, DialogContent, DialogHeader, DialogTitle } from './ui';
import { fetchLoyaltyHub, redeemLoyaltyRewardApi, type LoyaltyHubResponse } from '../lib/loyaltyHub';

type Props = {
  open: boolean;
  onClose: () => void;
  merchantId: string;
  /** Ưu tiên số đã lưu (guest_phone). */
  initialPhone?: string;
  onRedeemed?: () => void;
};

export const SuiLoyaltyRedeemModal: React.FC<Props> = ({
  open,
  onClose,
  merchantId,
  initialPhone,
  onRedeemed,
}) => {
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [hub, setHub] = useState<LoyaltyHubResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [redeemingId, setRedeemingId] = useState<number | null>(null);
  const [staffPin, setStaffPin] = useState('');

  const loadHub = async (phoneOverride?: string) => {
    if (!merchantId) return;
    const raw = (phoneOverride ?? phone).replace(/\s+/g, '').trim();
    const digits = raw.replace(/\D/g, '');
    setLoading(true);
    try {
      const data = await fetchLoyaltyHub(merchantId, digits.length >= 8 ? raw : undefined);
      setHub(data);
    } catch {
      toast.error('Không tải được chương trình điểm thưởng.');
      setHub(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!open || !merchantId) {
      if (!open) setHub(null);
      return;
    }
    const saved = (initialPhone || localStorage.getItem('guest_phone') || '').replace(/\s+/g, '');
    setPhone(saved);
    void loadHub(saved);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ tải lại khi mở modal / đổi shop
  }, [open, merchantId, initialPhone]);

  const handleRedeem = async (rewardId: number, costPoints: number) => {
    const p = phone.replace(/\s+/g, '').trim();
    if (p.length < 8) {
      toast.error('Nhập số điện thoại đúng (≥ 8 số) để đổi quà.');
      return;
    }
    const thr = hub?.redeemStaffPinThreshold ?? 300;
    const needPin =
      !!hub?.redeemStaffPinEnabled && costPoints >= thr && !staffPin.trim();
    if (needPin) {
      toast.error('Nhập PIN nhân viên để đổi quà có giá trị cao.');
      return;
    }
    setRedeemingId(rewardId);
    try {
      const res = await redeemLoyaltyRewardApi(merchantId, {
        phone: p,
        customerName: name.trim() || undefined,
        rewardId,
        ...(hub?.redeemStaffPinEnabled && costPoints >= thr
          ? { staffPin: staffPin.trim() }
          : {}),
      });
      toast.success(`Đã đổi: ${res.redeemed.title}. Còn ${res.remainingPoints} điểm.`);
      setStaffPin('');
      localStorage.setItem('guest_phone', p);
      onRedeemed?.();
      await loadHub(p);
    } catch (e: unknown) {
      const m = (e as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(typeof m === 'string' ? m : 'Không đổi được quà.');
    } finally {
      setRedeemingId(null);
    }
  };

  const pts = hub?.account?.points ?? 0;
  const eqUi = hub?.account?.equivalentSuiUi;

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto border-violet-200/80 bg-gradient-to-b from-violet-50/40 to-surface">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-violet-950">
            <Gift className="w-5 h-5 text-violet-600" />
            Đổi quà Sui Rewards
          </DialogTitle>
        </DialogHeader>

        <p className="text-xs text-stone-600 leading-relaxed">
          Mỗi <strong>{hub?.earnRuleVndPerPoint?.toLocaleString('vi-VN') ?? '1.000'}₫</strong> thanh toán đã xác nhận ={' '}
          <strong>1 điểm</strong>
          {hub?.loyaltyDoublePointsActive ? (
            <>
              {' '}
              — <strong className="text-violet-800">x{hub.loyaltyDoubleMultiplier ?? 2} điểm</strong> trong chiến dịch.
            </>
          ) : null}
          . Hiển thị &quot;tương đương SUI&quot; chỉ mang tính minh họa (
          {hub?.loyaltyUiSuiPerPoint != null ? String(hub.loyaltyUiSuiPerPoint) : '—'} SUI / điểm).
        </p>
        {hub?.loyaltyCustomerPolicyText?.trim() ? (
          <p className="text-[11px] text-stone-600 bg-stone-100/80 border border-stone-200 rounded-xl px-3 py-2 leading-snug">
            <strong className="text-stone-800">Chính sách:</strong> {hub.loyaltyCustomerPolicyText.trim()}
          </p>
        ) : null}

        <div className="space-y-2">
          <label className="text-[10px] font-black uppercase text-stone-500">Số điện thoại (nhận điểm khi đặt món)</label>
          <input
            className="w-full border border-violet-100 rounded-xl px-3 py-2.5 text-sm font-bold"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="09xxxxxxxx"
            inputMode="tel"
          />
        </div>
        <div className="space-y-2">
          <label className="text-[10px] font-black uppercase text-stone-500">Tên hiển thị (tuỳ chọn)</label>
          <input
            className="w-full border border-violet-100 rounded-xl px-3 py-2.5 text-sm"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="VD: Lan"
          />
        </div>

        {hub?.redeemStaffPinEnabled ? (
          <div className="space-y-2">
            <label className="text-[10px] font-black uppercase text-stone-500">
              PIN nhân viên (bắt buộc khi đổi quà ≥ {hub.redeemStaffPinThreshold ?? 300} điểm)
            </label>
            <input
              type="password"
              className="w-full border border-amber-200 rounded-xl px-3 py-2.5 text-sm font-mono"
              value={staffPin}
              onChange={(e) => setStaffPin(e.target.value)}
              placeholder="••••"
              autoComplete="off"
            />
          </div>
        ) : null}

        <Button
          type="button"
          variant="outline"
          className="w-full border-violet-200"
          onClick={() => void loadHub()}
          disabled={loading}
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Cập nhật điểm & quà'}
        </Button>

        {hub?.account && (
          <div className="rounded-xl bg-violet-600 text-white p-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest opacity-90">Điểm hiện có</p>
              <p className="text-2xl font-black leading-none mt-1">{pts.toLocaleString('vi-VN')}</p>
            </div>
            <div className="text-right">
              <p className="text-[10px] font-bold uppercase opacity-90 flex items-center justify-end gap-1">
                <Sparkles className="w-3 h-3" /> Ước tính UI
              </p>
              <p className="text-lg font-black">{eqUi != null ? `~${eqUi} SUI` : '—'}</p>
            </div>
          </div>
        )}

        <div className="space-y-2">
          <p className="text-[10px] font-black uppercase text-stone-500">Quà đổi được</p>
          {!hub?.rewards?.length ? (
            <p className="text-sm text-stone-500">Chưa có quà — chủ quán sẽ cấu hình trong hệ thống.</p>
          ) : (
            <ul className="space-y-2">
              {hub.rewards.map((r) => {
                const affordable = pts >= r.costPoints;
                return (
                  <li
                    key={r.id}
                    className={`rounded-xl border p-3 flex flex-col gap-2 ${
                      affordable ? 'border-emerald-200 bg-emerald-50/50' : 'border-stone-200 bg-stone-50/80'
                    }`}
                  >
                    <div className="flex justify-between gap-2">
                      <p className="text-sm font-black text-stone-900">{r.title}</p>
                      <span className="text-xs font-black text-violet-700 shrink-0">{r.costPoints} điểm</span>
                    </div>
                    {r.description && <p className="text-[11px] text-stone-600 leading-snug">{r.description}</p>}
                    <Button
                      type="button"
                      size="sm"
                      className="w-full bg-violet-600 hover:bg-violet-700"
                      disabled={!affordable || redeemingId === r.id}
                      onClick={() => void handleRedeem(r.id, r.costPoints)}
                    >
                      {redeemingId === r.id ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : affordable ? (
                        'Đổi ngay'
                      ) : (
                        'Chưa đủ điểm'
                      )}
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};
