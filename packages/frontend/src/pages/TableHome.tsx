import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useParams, useNavigate } from 'react-router-dom';
import {
  UtensilsCrossed,
  Star,
  ChevronRight,
  Loader2,
  Heart,
  Sparkles,
  MessageSquare,
  PhoneCall,
  MapPin,
  Phone,
  X,
  MousePointer2,
  Coins,
  QrCode,
  Store,
  CreditCard,
  Wallet,
} from 'lucide-react';
import api from '../lib/api';
import axios from 'axios';
import toast from 'react-hot-toast';
import { fetchOrderGuard, withOrderGeo, type OrderGuardConfig } from '../lib/customerOrderGeo';
import { ReviewModal } from '../components/ReviewModal';
import { WifiWelcomeModal } from '../components/WifiWelcomeModal';
import { withRetry } from '../lib/withRetry';
import { buildVietQrUrl, type PaymentInfo } from '../lib/vietqr';
import { fetchLoyaltyHub } from '../lib/loyaltyHub';
import {
  FALLBACK_SUI_PAYMENT_FIXED_MIST,
  FALLBACK_SUI_PAYMENT_FIXED_SUI,
  getClientSuiNetwork,
  openSlushWebWalletTab,
} from '../lib/cryptoTreasury';
import { CryptoTreasuryPanel } from '../components/CryptoTreasuryPanel';
import { SuiRewardsStrip } from '../components/SuiRewardsStrip';
import { SuiLoyaltyRedeemModal } from '../components/SuiLoyaltyRedeemModal';

interface Product {
  id: number;
  name: string;
  price: string;
  description?: string;
  imageUrl?: string;
  isFeatured?: boolean;
  isNew?: boolean;
}

export const TableHome: React.FC = () => {
  const { merchantId, shopId, tableId } = useParams<{
    merchantId?: string;
    shopId?: string;
    tableId: string;
  }>();
  const resolvedMerchantId = merchantId ?? shopId ?? '';
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [merchantInfo, setMerchantInfo] = useState<any>(null);
  const [featuredProducts, setFeaturedProducts] = useState<Product[]>([]);
  const [callingStaff, setCallingStaff] = useState(false);
  const [callSuccess, setCallSuccess] = useState(false);
  const [cooldownLeft, setCooldownLeft] = useState(0);
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [orderGuard, setOrderGuard] = useState<OrderGuardConfig>({ requireLocation: false });
  const [tableDisplayName, setTableDisplayName] = useState<string | null>(null);
  const [networkWeak, setNetworkWeak] = useState(false);
  const cooldownKey = `call_staff_cooldown_${resolvedMerchantId}_${tableId ?? ''}`;
  const loyaltyCooldownKey = `loyalty_pay_cooldown_${resolvedMerchantId}_${tableId ?? ''}`;
  const paymentCooldownKey = `call_payment_cooldown_${resolvedMerchantId}_${tableId ?? ''}`;
  const [loyaltyCooldownLeft, setLoyaltyCooldownLeft] = useState(0);
  const [paymentCooldownLeft, setPaymentCooldownLeft] = useState(0);
  const [callingPayment, setCallingPayment] = useState(false);
  const [showBillQrModal, setShowBillQrModal] = useState(false);
  const [billQrUrl, setBillQrUrl] = useState<string | null>(null);
  const [billPayFocus, setBillPayFocus] = useState<'qr' | 'sui'>('qr');
  const [hubTreasury, setHubTreasury] = useState<string | null>(null);
  const [hubSuiPaymentFixed, setHubSuiPaymentFixed] = useState<{
    sui: string;
    mist: string;
  } | null>(null);
  const [hubSuiNetwork, setHubSuiNetwork] = useState<string | null>(null);
  const [loyaltyHubTreasury, setLoyaltyHubTreasury] = useState<string | null>(null);
  const [loyaltyHubSuiPaymentFixed, setLoyaltyHubSuiPaymentFixed] = useState<{
    sui: string;
    mist: string;
  } | null>(null);
  const [loyaltyHubSuiNetwork, setLoyaltyHubSuiNetwork] = useState<string | null>(null);
  const [showLoyaltyModal, setShowLoyaltyModal] = useState(false);
  const [loyaltyStep, setLoyaltyStep] = useState<'pick' | 'qr'>('pick');
  const [loyaltyPayHighlight, setLoyaltyPayHighlight] = useState<'qr' | 'sui'>('qr');
  const [loyaltyQrUrl, setLoyaltyQrUrl] = useState<string | null>(null);
  const [loyaltySubmitting, setLoyaltySubmitting] = useState(false);
  const [suiRedeemOpen, setSuiRedeemOpen] = useState(false);

  useEffect(() => {
    const until = Number(sessionStorage.getItem(cooldownKey) || 0);
    const now = Date.now();
    if (until > now) {
      setCooldownLeft(Math.ceil((until - now) / 1000));
    }
  }, [cooldownKey]);

  useEffect(() => {
    const until = Number(sessionStorage.getItem(loyaltyCooldownKey) || 0);
    const now = Date.now();
    if (until > now) {
      setLoyaltyCooldownLeft(Math.ceil((until - now) / 1000));
    }
  }, [loyaltyCooldownKey]);

  useEffect(() => {
    const until = Number(sessionStorage.getItem(paymentCooldownKey) || 0);
    const now = Date.now();
    if (until > now) {
      setPaymentCooldownLeft(Math.ceil((until - now) / 1000));
    }
  }, [paymentCooldownKey]);

  useEffect(() => {
    if (cooldownLeft <= 0) return;
    const id = setInterval(() => {
      setCooldownLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [cooldownLeft]);

  useEffect(() => {
    if (loyaltyCooldownLeft <= 0) return;
    const id = setInterval(() => {
      setLoyaltyCooldownLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [loyaltyCooldownLeft]);

  useEffect(() => {
    if (paymentCooldownLeft <= 0) return;
    const id = setInterval(() => {
      setPaymentCooldownLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [paymentCooldownLeft]);

  useEffect(() => {
    if (!showBillQrModal && !showLoyaltyModal && !suiRedeemOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [showLoyaltyModal, showBillQrModal, suiRedeemOpen]);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const queryParams = new URLSearchParams(window.location.search);
        const token = queryParams.get('token');
        const paddedTableId = tableId?.padStart(2, '0');

        const [menuRes, guardCfg, tableRes] = await Promise.all([
          withRetry(() => api.get(`/public/menu/${resolvedMerchantId}`), 1, 350),
          withRetry(() => fetchOrderGuard(api, resolvedMerchantId), 1, 350),
          withRetry(
            () =>
              api
                .get(`/public/table/${resolvedMerchantId}/${paddedTableId}`)
                .catch(() => ({ data: null })),
            1,
            350,
          ),
        ]);
        setNetworkWeak(false);
        setOrderGuard(guardCfg);
        setTableDisplayName(
          (tableRes as { data?: { displayName?: string } })?.data?.displayName ??
            `Bàn ${parseInt(paddedTableId || '0', 10) || tableId}`,
        );
        
        const m = menuRes.data.merchant;
        setMerchantInfo({
          ...m,
          logoUrl: m?.logoUrl || m?.logo_url,
          bannerUrl: m?.bannerUrl || m?.banner_url,
          openTime: m?.openTime || m?.open_time,
          closeTime: m?.closeTime || m?.close_time,
          wifiSsid: m?.wifiSsid ?? m?.wifi_ssid,
          wifiPassword: m?.wifiPassword ?? m?.wifi_password,
        });

        try {
          // New QR scan = ignore old paid sessionId, get a fresh session.
          const storedSessionId = !token
            ? localStorage.getItem(`session_${resolvedMerchantId}_${paddedTableId}`)
            : null;
          const queryString = [
            token ? `token=${token}` : null,
            storedSessionId ? `sessionId=${storedSessionId}` : null,
          ].filter(Boolean).join('&');
          const sessionRes = await api.get(
            `/public/session/${resolvedMerchantId}/${paddedTableId}${queryString ? `?${queryString}` : ''}`
          );

          if (sessionRes.data.canOrder === false) {
            setSessionError(sessionRes.data.message);
            setSessionId(null);
            localStorage.removeItem(`session_${resolvedMerchantId}_${paddedTableId}`);
          } else {
            setSessionId(sessionRes.data.id);
            localStorage.setItem(`session_${resolvedMerchantId}_${paddedTableId}`, sessionRes.data.id);
            setSessionError(null);
          }

          if (token) {
            window.history.replaceState({}, '', window.location.pathname);
          }
        } catch (sErr: any) {
          if (sErr.response?.status === 403) {
            setSessionError(sErr.response.data.message);
            setSessionId(null);
          }
        }

        const allProducts: Product[] = menuRes.data.categories.flatMap((c: any) => c.products);
        const featured = allProducts.filter(p => p.isFeatured || p.isNew);
        setFeaturedProducts(featured.length > 0 ? featured : allProducts.slice(0, 6));
      } catch (error: any) {
        console.error('Error fetching table home data:', error);
        setNetworkWeak(true);
        toast.error('Mạng yếu, vui lòng thử lại.');
      } finally {
        setLoading(false);
      }
    };

    if (resolvedMerchantId && tableId) fetchData();
  }, [resolvedMerchantId, tableId]);

  const handleCallStaff = async () => {
    if (!sessionId) {
      alert('Vui lòng quét mã QR tại bàn để gọi nhân viên.');
      return;
    }
    if (callingStaff || cooldownLeft > 0) return;
    setCallingStaff(true);
    try {
      const basePayload = {
        merchantId: resolvedMerchantId,
        tableNumber: tableId?.padStart(2, '0'),
        sessionId: sessionId ?? undefined,
        type: 'call_staff',
        totalPrice: '0',
        items: [{ productId: 'placeholder', quantity: 1, price: 0, notes: 'Staff call request' }],
      };
      const payload = await withOrderGeo(orderGuard, basePayload);
      await api.post('/orders', payload);
      toast.success('Đã gọi, vui lòng chờ nhân viên.');
      setCallSuccess(true);
      const cooldownSeconds = 15;
      const until = Date.now() + cooldownSeconds * 1000;
      sessionStorage.setItem(cooldownKey, String(until));
      setCooldownLeft(cooldownSeconds);
      setTimeout(() => setCallSuccess(false), 3000);
    } catch (error: unknown) {
      console.error('Error calling staff:', error);
      const msg = axios.isAxiosError(error)
        ? (error.response?.data as { message?: string })?.message
        : error instanceof Error
          ? error.message
          : 'Không thể gọi nhân viên.';
      toast.error(typeof msg === 'string' ? msg : 'Không thể gọi nhân viên.');
    } finally {
      setCallingStaff(false);
    }
  };

  const openLoyaltyModal = () => {
    setLoyaltyStep('pick');
    setLoyaltyQrUrl(null);
    setLoyaltyPayHighlight('qr');
    setLoyaltyHubTreasury(null);
    setLoyaltyHubSuiPaymentFixed(null);
    setLoyaltyHubSuiNetwork(null);
    setShowLoyaltyModal(true);
  };

  const submitCallPayment = async (preference?: 'at_table' | 'bank_qr' | 'sui_crypto') => {
    if (!sessionId) {
      toast.error('Vui lòng quét mã QR tại bàn để gọi thanh toán.');
      return;
    }
    if (callingPayment || paymentCooldownLeft > 0) return;
    setCallingPayment(true);
    try {
      if (preference === 'sui_crypto') {
        openSlushWebWalletTab(getClientSuiNetwork());
      }
      const paddedTable = tableId?.padStart(2, '0');
      const note =
        preference === 'at_table'
          ? 'Khách chọn thanh toán tại bàn'
          : preference === 'bank_qr'
            ? 'Khách chọn QR ngân hàng'
            : preference === 'sui_crypto'
              ? 'Khách chọn thanh toán Sui / crypto'
          : 'Khách gọi thanh toán bill';
      const basePayload = {
        merchantId: resolvedMerchantId,
        tableNumber: paddedTable,
        sessionId: sessionId ?? undefined,
        type: 'call_payment' as const,
        ...(preference ? { paymentPreference: preference } : {}),
        totalPrice: '0',
        items: [
          {
            productId: 'placeholder',
            quantity: 1,
            price: 0,
            notes: note,
          },
        ],
      };
      const payload = await withOrderGeo(orderGuard, basePayload);
      await api.post('/orders', payload);
      toast.success(
        preference === 'bank_qr'
          ? 'Đã báo thu ngân — mã QR bên dưới.'
          : preference === 'sui_crypto'
            ? 'Đã báo thu ngân — thanh toán SUI bên dưới.'
          : preference === 'at_table'
            ? 'Đã báo thu ngân tới bàn.'
            : 'Đã gửi yêu cầu thanh toán tới thu ngân.',
      );
      const cooldownSeconds = 18;
      sessionStorage.setItem(
        paymentCooldownKey,
        String(Date.now() + cooldownSeconds * 1000),
      );
      setPaymentCooldownLeft(cooldownSeconds);

      if (preference === 'bank_qr' || preference === 'sui_crypto') {
        try {
          const { data } = await api.get<PaymentInfo>(
            `/merchants/${resolvedMerchantId}/payment-info`,
          );
          const addInfo = `Ban ${paddedTable} thanh toan`;
          setBillQrUrl(buildVietQrUrl(data, 0, addInfo));
        } catch {
          setBillQrUrl(null);
        }
        setBillPayFocus(preference === 'sui_crypto' ? 'sui' : 'qr');
        try {
          const hub = await fetchLoyaltyHub(resolvedMerchantId);
          setHubTreasury(hub.suiTreasuryAddress || null);
          setHubSuiPaymentFixed({
            sui: hub.suiPaymentFixedSui ?? FALLBACK_SUI_PAYMENT_FIXED_SUI,
            mist: hub.suiPaymentFixedMist ?? FALLBACK_SUI_PAYMENT_FIXED_MIST,
          });
          setHubSuiNetwork(hub.suiNetwork ?? null);
        } catch {
          setHubTreasury(null);
          setHubSuiPaymentFixed({
            sui: FALLBACK_SUI_PAYMENT_FIXED_SUI,
            mist: FALLBACK_SUI_PAYMENT_FIXED_MIST,
          });
          setHubSuiNetwork(null);
        }
        setShowBillQrModal(true);
      }
    } catch (error: unknown) {
      console.error('Call payment:', error);
      const msg = axios.isAxiosError(error)
        ? (error.response?.data as { message?: string })?.message
        : error instanceof Error
          ? error.message
          : 'Không gửi được yêu cầu.';
      toast.error(typeof msg === 'string' ? msg : 'Không gửi được yêu cầu.');
    } finally {
      setCallingPayment(false);
    }
  };

  const submitLoyaltyPay = async (method: 'at_table' | 'bank_qr' | 'sui_crypto') => {
    if (!sessionId) {
      toast.error('Vui lòng quét mã QR tại bàn để sử dụng thanh toán tích điểm.');
      return;
    }
    if (loyaltySubmitting || loyaltyCooldownLeft > 0) return;
    setLoyaltySubmitting(true);
    try {
      if (method === 'sui_crypto') {
        openSlushWebWalletTab(getClientSuiNetwork());
      }
      const paddedTable = tableId?.padStart(2, '0');
      const label =
        method === 'at_table'
          ? 'tại bàn'
          : method === 'bank_qr'
            ? 'QR ngân hàng'
            : 'Sui / crypto';
      const basePayload = {
        merchantId: resolvedMerchantId,
        tableNumber: paddedTable,
        sessionId: sessionId ?? undefined,
        type: 'loyalty_pay_request',
        loyaltyPaymentMethod: method,
        totalPrice: '0',
        items: [
          {
            productId: 'placeholder',
            quantity: 1,
            price: 0,
            notes: `Thanh toán tích điểm — ${label}`,
          },
        ],
      };
      const payload = await withOrderGeo(orderGuard, basePayload);
      await api.post('/orders', payload);
      toast.success('Đã gửi yêu cầu tới nhân viên và thu ngân.');
      const cooldownSeconds = 25;
      sessionStorage.setItem(
        loyaltyCooldownKey,
        String(Date.now() + cooldownSeconds * 1000),
      );
      setLoyaltyCooldownLeft(cooldownSeconds);

      if (method === 'bank_qr' || method === 'sui_crypto') {
        setLoyaltyPayHighlight(method === 'sui_crypto' ? 'sui' : 'qr');
        try {
          const hub = await fetchLoyaltyHub(resolvedMerchantId);
          setLoyaltyHubTreasury(hub.suiTreasuryAddress || null);
          setLoyaltyHubSuiPaymentFixed({
            sui: hub.suiPaymentFixedSui ?? FALLBACK_SUI_PAYMENT_FIXED_SUI,
            mist: hub.suiPaymentFixedMist ?? FALLBACK_SUI_PAYMENT_FIXED_MIST,
          });
          setLoyaltyHubSuiNetwork(hub.suiNetwork ?? null);
        } catch {
          setLoyaltyHubTreasury(null);
          setLoyaltyHubSuiPaymentFixed({
            sui: FALLBACK_SUI_PAYMENT_FIXED_SUI,
            mist: FALLBACK_SUI_PAYMENT_FIXED_MIST,
          });
          setLoyaltyHubSuiNetwork(null);
        }
        try {
          const { data } = await api.get<PaymentInfo>(
            `/merchants/${resolvedMerchantId}/payment-info`,
          );
          const addInfo = `Ban ${paddedTable} TT tich diem`;
          setLoyaltyQrUrl(buildVietQrUrl(data, 0, addInfo));
          setLoyaltyStep('qr');
        } catch {
          setLoyaltyQrUrl(null);
          setLoyaltyStep('qr');
        }
      } else {
        setShowLoyaltyModal(false);
        setLoyaltyStep('pick');
      }
    } catch (error: unknown) {
      console.error('Loyalty pay request:', error);
      const msg = axios.isAxiosError(error)
        ? (error.response?.data as { message?: string })?.message
        : error instanceof Error
          ? error.message
          : 'Không gửi được yêu cầu.';
      toast.error(typeof msg === 'string' ? msg : 'Không gửi được yêu cầu.');
    } finally {
      setLoyaltySubmitting(false);
    }
  };

  const renderProductSection = () => (
    <section className="mt-10">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-2">
          <div className="w-1.5 h-6 bg-orange-300 rounded-full" />
          <h3 className="text-lg font-black text-stone-800 tracking-tight">Món ngon nổi bật</h3>
        </div>
        <button
          onClick={() => navigate(`/order/${resolvedMerchantId}/${tableId}/menu`)}
          className="text-xs font-bold text-orange-600 flex items-center gap-1 group"
        >
          Xem tất cả <ChevronRight size={14} className="group-hover:translate-x-1 transition-transform" />
        </button>
      </div>

      <div className="flex gap-4 overflow-x-auto no-scrollbar pb-4 snap-x">
        {featuredProducts.map(product => (
          <div
            key={product.id}
            onClick={() => navigate(`/order/${resolvedMerchantId}/${tableId}/menu`)}
            className="relative flex-shrink-0 w-44 rounded-3xl bg-surface shadow-md border border-stone-100 overflow-hidden snap-start cursor-pointer group"
          >
            <div className="h-40 overflow-hidden relative">
              {product.imageUrl ? (
                <img src={product.imageUrl} alt={product.name} className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500" />
              ) : (
                <div className="w-full h-full bg-stone-100 flex items-center justify-center">
                  <Sparkles className="text-stone-200 w-12 h-12" />
                </div>
              )}
              {product.isNew && (
                <div className="absolute top-3 left-3 bg-orange-400 text-white text-[9px] font-black px-2 py-0.5 rounded-full shadow-lg overflow-hidden ring-1 ring-orange-200/60">
                  MỚI
                </div>
              )}
              <div className="absolute top-3 right-3 w-7 h-7 rounded-full bg-surface/80 backdrop-blur-sm flex items-center justify-center text-stone-400 group-hover:text-red-500 transition-colors">
                <Heart size={14} className={product.isFeatured ? 'fill-red-500 text-red-500' : ''} />
              </div>
            </div>
            <div className="p-4">
              <h4 className="font-bold text-sm text-stone-800 line-clamp-1 mb-1">{product.name}</h4>
              <p className="text-orange-600 font-black text-sm">
                {Intl.NumberFormat('vi-VN').format(+product.price)}đ
              </p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-stone-50">
        <div className="w-16 h-16 rounded-3xl bg-surface shadow-xl flex items-center justify-center mb-6 animate-pulse">
          <Loader2 className="w-8 h-8 animate-spin text-orange-400" />
        </div>
        <p className="text-xs font-black uppercase tracking-widest text-stone-400">
          Đang chuẩn bị không gian...
        </p>
      </div>
    );
  }

  const billPayQrPortal =
    showBillQrModal &&
    typeof document !== 'undefined' &&
    createPortal(
      <div
        className="fixed inset-0 z-[335] flex items-end justify-center sm:items-center p-4 bg-black/55 backdrop-blur-[2px]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="bill-qr-title"
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            setShowBillQrModal(false);
            setBillQrUrl(null);
            setHubTreasury(null);
            setHubSuiPaymentFixed(null);
            setHubSuiNetwork(null);
            setBillPayFocus('qr');
          }
        }}
      >
        <div
          className="w-full max-w-md rounded-t-[2rem] sm:rounded-[2rem] bg-surface shadow-2xl max-h-[85vh] overflow-y-auto"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between border-b border-emerald-100 px-5 py-4 rounded-t-[2rem] sm:rounded-t-[2rem] bg-emerald-50/40">
            <h2 id="bill-qr-title" className="text-base font-black text-emerald-950">
              {billPayFocus === 'sui' ? 'Thanh toán Sui / crypto' : 'Quét QR thanh toán'}
            </h2>
            <button
              type="button"
              className="rounded-full p-2 text-stone-400 hover:bg-emerald-100"
              onClick={() => {
                setShowBillQrModal(false);
                setBillQrUrl(null);
                setHubTreasury(null);
                setHubSuiPaymentFixed(null);
                setHubSuiNetwork(null);
                setBillPayFocus('qr');
              }}
            >
              <X size={20} />
            </button>
          </div>
          <div className="p-5 space-y-4">
            <p className="text-xs text-stone-600">
              {billPayFocus === 'sui'
                ? 'Thu ngân đã nhận báo. Gửi SUI (hoặc token hỗ trợ) tới địa chỉ dưới — ghi memo theo bàn / hóa đơn. Có thể dùng thêm VietQR nếu quán hỗ trợ.'
                : 'Thu ngân đã nhận báo. Quét mã bằng app ngân hàng — số tiền theo hóa đơn / hướng dẫn nhân viên. Hoặc thanh toán SUI bên dưới.'}
            </p>
            {billPayFocus === 'sui' ? (
              <>
                <div className="rounded-2xl border-2 border-violet-300 bg-violet-50/60 p-4 ring-2 ring-violet-200/80">
                  <p className="text-[11px] font-black uppercase tracking-widest text-violet-950 mb-3">
                    Ưu tiên: Sui (SUI)
                  </p>
                  <CryptoTreasuryPanel
                    compact
                    suiTreasuryOverride={hubTreasury}
                    memoHint={`Ban ${tableId?.padStart(2, '0') ?? ''} — thanh toan`}
                    fixedPaymentSui={hubSuiPaymentFixed?.sui}
                    fixedPaymentMist={hubSuiPaymentFixed?.mist}
                    suiNetwork={hubSuiNetwork ?? undefined}
                  />
                </div>
                {billQrUrl ? (
                  <div className="rounded-2xl border-2 border-emerald-200 bg-emerald-50/50 p-4 flex flex-col items-center">
                    <p className="text-[10px] font-black text-emerald-900 uppercase tracking-widest mb-2 w-full text-center">
                      VietQR (tuỳ chọn)
                    </p>
                    <img
                      src={billQrUrl}
                      alt="VietQR"
                      className="w-56 h-56 object-contain rounded-xl bg-surface border border-emerald-100"
                    />
                  </div>
                ) : (
                  <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-[11px] font-bold text-emerald-950">
                    Quán chưa cấu hình VietQR — chỉ thanh toán crypto hoặc tại bàn.
                  </div>
                )}
              </>
            ) : (
              <>
                {billQrUrl ? (
                  <div className="rounded-2xl border-2 border-emerald-200 bg-emerald-50/50 p-4 flex flex-col items-center">
                    <img
                      src={billQrUrl}
                      alt="VietQR"
                      className="w-56 h-56 object-contain rounded-xl bg-surface border border-emerald-100"
                    />
                  </div>
                ) : (
                  <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-[11px] font-bold text-emerald-950">
                    Quán chưa cấu hình VietQR. Vui lòng nhờ quầy phát mã hoặc thanh toán tại bàn.
                  </div>
                )}
                <div className="rounded-2xl border border-violet-100 bg-violet-50/30 p-4">
                  <p className="text-[11px] font-black uppercase tracking-widest text-violet-950 mb-3">
                    Hoặc crypto (SUI / SOL)
                  </p>
                  <CryptoTreasuryPanel
                    compact
                    suiTreasuryOverride={hubTreasury}
                    memoHint={`Ban ${tableId?.padStart(2, '0') ?? ''} — thanh toan`}
                    fixedPaymentSui={hubSuiPaymentFixed?.sui}
                    fixedPaymentMist={hubSuiPaymentFixed?.mist}
                    suiNetwork={hubSuiNetwork ?? undefined}
                  />
                </div>
              </>
            )}
            <button
              type="button"
              className="w-full h-12 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black uppercase tracking-widest"
              onClick={() => {
                setShowBillQrModal(false);
                setBillQrUrl(null);
                setHubTreasury(null);
                setHubSuiPaymentFixed(null);
                setHubSuiNetwork(null);
                setBillPayFocus('qr');
              }}
            >
              Đóng
            </button>
          </div>
        </div>
      </div>,
      document.body,
    );

  const loyaltyModal =
    showLoyaltyModal &&
    typeof document !== 'undefined' &&
    createPortal(
      <div
        className="fixed inset-0 z-[340] flex items-end justify-center sm:items-center p-4 bg-black/55 backdrop-blur-[2px]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="loyalty-modal-title"
        onClick={(e) => {
          if (e.target === e.currentTarget && loyaltyStep === 'pick') {
            setShowLoyaltyModal(false);
          }
        }}
      >
        <div
          className="w-full max-w-md rounded-t-[2rem] sm:rounded-[2rem] bg-surface shadow-2xl max-h-[85vh] overflow-y-auto sm:animate-in sm:fade-in-0 sm:zoom-in-95 duration-200"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="sticky top-0 z-10 flex items-center justify-between border-b border-yellow-200 bg-yellow-50/90 px-5 py-4 rounded-t-[2rem] sm:rounded-t-[2rem]">
            <h2 id="loyalty-modal-title" className="text-base font-black text-yellow-950 pr-2">
              {loyaltyStep === 'pick'
                ? 'Thanh toán tích điểm'
                : loyaltyPayHighlight === 'sui'
                  ? 'Sui / VietQR'
                  : 'Quét QR ngân hàng'}
            </h2>
            <button
              type="button"
              className="rounded-full p-2 text-stone-500 hover:bg-yellow-100 hover:text-stone-800"
              onClick={() => {
                setShowLoyaltyModal(false);
                setLoyaltyStep('pick');
                setLoyaltyQrUrl(null);
                setLoyaltyHubTreasury(null);
                setLoyaltyHubSuiPaymentFixed(null);
                setLoyaltyHubSuiNetwork(null);
              }}
            >
              <X size={20} />
            </button>
          </div>

          <div className="p-5 space-y-4">
            {loyaltyStep === 'pick' ? (
              <>
                <p className="text-xs font-medium text-stone-600 leading-relaxed">
                  Chọn hình thức để quán ghi nhận và cử nhân viên / thu ngân hỗ trợ bạn ngay.
                </p>
                {!sessionId && (
                  <p className="text-[11px] font-bold text-red-600 bg-red-50 rounded-xl px-3 py-2">
                    Vui lòng quét mã QR tại bàn để gửi yêu cầu.
                  </p>
                )}
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    disabled={!sessionId || loyaltySubmitting || loyaltyCooldownLeft > 0}
                    onClick={() => void submitLoyaltyPay('at_table')}
                    className="flex flex-col items-center justify-center gap-1 rounded-2xl border-2 border-emerald-200 bg-emerald-50 px-3 py-3 text-center transition-all hover:border-emerald-300 disabled:opacity-45"
                  >
                    <Store size={22} className="text-emerald-700" />
                    <span className="text-[10px] font-black text-stone-900 leading-tight">Tại bàn</span>
                  </button>
                  <button
                    type="button"
                    disabled={!sessionId || loyaltySubmitting || loyaltyCooldownLeft > 0}
                    onClick={() => void submitLoyaltyPay('bank_qr')}
                    className="flex flex-col items-center justify-center gap-1 rounded-2xl border-2 border-emerald-200 bg-emerald-50 px-3 py-3 text-center transition-all hover:border-emerald-300 disabled:opacity-45"
                  >
                    <QrCode size={22} className="text-emerald-900" />
                    <span className="text-[10px] font-black text-stone-900 leading-tight">VietQR</span>
                  </button>
                  <button
                    type="button"
                    disabled={!sessionId || loyaltySubmitting || loyaltyCooldownLeft > 0}
                    onClick={() => void submitLoyaltyPay('sui_crypto')}
                    className="flex flex-col items-center justify-center gap-1 rounded-2xl border-2 border-violet-300 bg-violet-50 px-3 py-3 text-center transition-all hover:border-violet-400 disabled:opacity-45"
                  >
                    <Wallet size={22} className="text-violet-700" />
                    <span className="text-[10px] font-black text-violet-950 leading-tight">Sui / crypto</span>
                  </button>
                  <button
                    type="button"
                    disabled={loyaltySubmitting || loyaltyCooldownLeft > 0}
                    onClick={() => {
                      setShowLoyaltyModal(false);
                      setSuiRedeemOpen(true);
                    }}
                    className="flex flex-col items-center justify-center gap-1 rounded-2xl border-2 border-amber-200 bg-amber-50 px-3 py-3 text-center transition-all hover:border-amber-300 disabled:opacity-45"
                  >
                    <Coins size={22} className="text-amber-700" />
                    <span className="text-[10px] font-black text-amber-950 leading-tight">Đổi quà</span>
                  </button>
                </div>
                {loyaltySubmitting ? (
                  <div className="flex justify-center py-1">
                    <Loader2 size={22} className="animate-spin text-stone-400" />
                  </div>
                ) : null}
              </>
            ) : (
              <>
                <p className="text-xs font-medium text-stone-600">
                  {loyaltyPayHighlight === 'sui'
                    ? 'Thu ngân đã nhận báo. Ưu tiên gửi SUI — có thể kèm VietQR nếu quán bật.'
                    : 'Yêu cầu đã gửi tới quầy. Quét mã để chuyển khoản (ghi rõ nội dung trên mã). Nếu chưa có QR, vui lòng hỏi nhân viên.'}
                </p>
                {loyaltyPayHighlight === 'sui' ? (
                  <>
                    <div className="rounded-2xl border-2 border-violet-300 bg-violet-50/60 p-3 ring-2 ring-violet-200/70">
                      <p className="text-[10px] font-black uppercase tracking-widest text-violet-950 mb-2">
                        Sui (SUI) — ưu tiên
                      </p>
                      <CryptoTreasuryPanel
                        compact
                        suiTreasuryOverride={loyaltyHubTreasury}
                        memoHint={`Ban ${tableId?.padStart(2, '0') ?? ''} — tich diem`}
                        fixedPaymentSui={loyaltyHubSuiPaymentFixed?.sui}
                        fixedPaymentMist={loyaltyHubSuiPaymentFixed?.mist}
                        suiNetwork={loyaltyHubSuiNetwork ?? undefined}
                      />
                    </div>
                    {loyaltyQrUrl ? (
                      <div className="rounded-2xl border-2 border-yellow-200 bg-yellow-50/60 p-4 flex flex-col items-center">
                        <p className="text-[10px] font-black text-yellow-900 uppercase tracking-widest mb-2">
                          VietQR (tuỳ chọn)
                        </p>
                        <img
                          src={loyaltyQrUrl}
                          alt="VietQR thanh toán"
                          className="w-56 h-56 object-contain rounded-xl bg-surface border border-yellow-100"
                        />
                        <p className="text-[10px] font-bold text-stone-500 mt-3 text-center">
                          Quét bằng app ngân hàng — số tiền theo hướng dẫn nhân viên
                        </p>
                      </div>
                    ) : (
                      <div className="rounded-2xl bg-yellow-50 border border-yellow-200 px-4 py-3 text-[11px] font-bold text-yellow-950">
                        Quán chưa cấu hình VietQR — dùng Sui hoặc hỏi quầy.
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    {loyaltyQrUrl ? (
                      <div className="rounded-2xl border-2 border-yellow-200 bg-yellow-50/60 p-4 flex flex-col items-center">
                        <img
                          src={loyaltyQrUrl}
                          alt="VietQR thanh toán"
                          className="w-56 h-56 object-contain rounded-xl bg-surface border border-yellow-100"
                        />
                        <p className="text-[10px] font-bold text-stone-500 mt-3 text-center">
                          Quét bằng app ngân hàng — số tiền có thể điều chỉnh theo hướng dẫn nhân viên
                        </p>
                      </div>
                    ) : (
                      <div className="rounded-2xl bg-yellow-50 border border-yellow-200 px-4 py-3 text-[11px] font-bold text-yellow-950">
                        Quán chưa cấu hình VietQR trong cài đặt. Thu ngân vẫn nhận được báo — bạn có thể nhờ quầy mở mã QR.
                      </div>
                    )}
                    <div className="rounded-2xl border border-violet-100 bg-violet-50/30 p-3">
                      <p className="text-[10px] font-black uppercase tracking-widest text-violet-950 mb-2">
                        Crypto (SUI / SOL)
                      </p>
                      <CryptoTreasuryPanel
                        compact
                        suiTreasuryOverride={loyaltyHubTreasury}
                        memoHint={`Ban ${tableId?.padStart(2, '0') ?? ''} — tich diem`}
                        fixedPaymentSui={loyaltyHubSuiPaymentFixed?.sui}
                        fixedPaymentMist={loyaltyHubSuiPaymentFixed?.mist}
                        suiNetwork={loyaltyHubSuiNetwork ?? undefined}
                      />
                    </div>
                  </>
                )}
                <button
                  type="button"
                  className="w-full h-12 rounded-xl bg-yellow-500 hover:bg-yellow-600 text-yellow-950 text-xs font-black uppercase tracking-widest"
                  onClick={() => {
                    setShowLoyaltyModal(false);
                    setLoyaltyStep('pick');
                    setLoyaltyQrUrl(null);
                    setLoyaltyHubTreasury(null);
                    setLoyaltyHubSuiPaymentFixed(null);
                    setLoyaltyHubSuiNetwork(null);
                  }}
                >
                  Đóng
                </button>
              </>
            )}
          </div>
        </div>
      </div>,
      document.body,
    );

  return (
    <>
    <div className="max-w-lg mx-auto min-h-screen relative overflow-x-clip text-stone-900 pb-32 notranslate bg-[#fff7ed]" translate="no">
      <WifiWelcomeModal
        wifiSsid={merchantInfo?.wifiSsid ?? merchantInfo?.wifi_ssid}
        wifiPassword={merchantInfo?.wifiPassword ?? merchantInfo?.wifi_password}
      />
      {sessionError && (
        <div className="p-4 bg-red-50 border-b border-red-100 flex items-start gap-3 animate-in slide-in-from-top-2 duration-300">
          <div className="w-8 h-8 rounded-full bg-red-100 flex items-center justify-center flex-shrink-0">
            <X size={16} className="text-red-500" />
          </div>
          <div>
            <p className="text-xs font-bold text-red-900 leading-none mb-1">Chế độ xem thông tin</p>
            <p className="text-[10px] font-medium text-red-700/70 leading-tight">Vui lòng quét mã QR tại bàn để sử dụng các tính năng gọi món/gọi nhân viên.</p>
          </div>
        </div>
      )}
      {networkWeak && (
        <div className="p-4 bg-amber-50 border-b border-amber-100 flex items-start gap-3">
          <div className="w-8 h-8 rounded-full bg-amber-100 flex items-center justify-center flex-shrink-0">
            <X size={16} className="text-amber-500" />
          </div>
          <div>
            <p className="text-xs font-bold text-amber-900 leading-none mb-1">Mạng yếu</p>
            <p className="text-[10px] font-medium text-amber-700/70 leading-tight">
              Kết nối không ổn định, vui lòng tải lại nếu chưa thấy dữ liệu mới.
            </p>
          </div>
        </div>
      )}
      {resolvedMerchantId ? (
        <div className="px-4 mt-3">
          <SuiRewardsStrip merchantId={resolvedMerchantId} />
        </div>
      ) : null}

      {/* ─── HERO SECTION ─── */}
      <div className="relative h-64 overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-black/20 to-stone-50 z-10" />
        {merchantInfo?.bannerUrl ? (
          <img src={merchantInfo.bannerUrl} alt="Cover" className="w-full h-full object-cover scale-110" />
        ) : merchantInfo?.logoUrl ? (
          <img src={merchantInfo.logoUrl} alt="Cover" className="w-full h-full object-cover scale-110 blur-[2px]" />
        ) : (
          <img src="https://images.unsplash.com/photo-1554118811-1e0d58224f24?w=800&q=80" alt="Cover" className="w-full h-full object-cover" />
        )}

        <div className="absolute bottom-10 left-0 right-0 px-6 z-20">
          <div className="flex items-end gap-4">
            <div className="w-20 h-20 rounded-2xl bg-surface p-1 shadow-2xl border-2 border-white overflow-hidden">
              {merchantInfo?.logoUrl ? (
                <img src={merchantInfo.logoUrl} alt="Logo" className="w-full h-full object-cover rounded-xl" />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-orange-300 to-orange-500 flex items-center justify-center rounded-xl">
                  <UtensilsCrossed className="text-white w-10 h-10" />
                </div>
              )}
            </div>
            <div className="flex-1 pb-1">
              <h1 className="text-2xl font-black text-white leading-tight drop-shadow-md">
                {merchantInfo?.name || 'Sui Cafe'}
              </h1>
              <div className="flex items-center gap-2 mt-1">
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ring-1 bg-[#ffedd5] text-[#9a3412] ring-[#fdba74]">
                  {tableDisplayName ?? `Bàn ${tableId}`}
                </span>
                <span className="text-white/80 text-xs font-medium flex items-center gap-1">
                  <Star size={12} className="fill-yellow-400 text-yellow-400" /> 4.9 (200+)
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="px-6 -mt-6 relative z-10">
        {/* ─── MAIN ACTIONS ─── */}
        <div className="grid grid-cols-2 gap-4">
          <button
            type="button"
            onClick={() => navigate(`/order/${resolvedMerchantId}/${tableId}/menu`)}
            className="col-span-2 group relative overflow-hidden h-36 rounded-[2.5rem] shadow-xl active:scale-[0.98] transition-all flex items-center justify-between px-8 ring-2 ring-[#fdba74]"
            style={{
              background: 'linear-gradient(135deg, #fb923c 0%, #f97316 42%, #ea580c 100%)',
            }}
          >
            {/* Pulsing light rings */}
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full h-full">
               <div className="absolute inset-0 rounded-full bg-surface/10 animate-ping opacity-20" style={{ animationDuration: '3s' }} />
               <div className="absolute inset-0 rounded-full bg-surface/5 animate-pulse" style={{ animationDuration: '4s' }} />
            </div>

            <div className="absolute top-0 right-0 -mr-8 -mt-8 w-32 h-32 bg-surface/10 rounded-full blur-3xl group-hover:scale-150 transition-transform duration-700" />
            
            <div className="relative z-10 text-left text-white" style={{ textShadow: '0 1px 3px rgba(0,0,0,0.35)' }}>
              <div className="flex items-center gap-2 mb-2">
                <span className="w-8 h-[2px] bg-surface/70 rounded-full" />
                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-white">
                  E-Menu Digital
                </p>
              </div>
              <h2 className="text-3xl font-black tracking-tighter leading-none mb-1 text-white">
                GỌI MÓN NGAY
              </h2>
              <div className="flex items-center gap-1 text-[10px] font-bold text-white/95">
                 <span>Chạm để khám phá thực đơn</span>
                 <div className="animate-float-slow ml-1 text-white">
                    <MousePointer2 size={12} />
                 </div>
              </div>
            </div>

            <div className="relative z-10 flex flex-col items-center gap-2 text-white">
              <div className="w-16 h-16 bg-surface/30 rounded-2xl flex items-center justify-center backdrop-blur-sm group-hover:rotate-12 transition-transform shadow-inner ring-2 ring-white/50">
                <UtensilsCrossed size={32} strokeWidth={2.25} />
              </div>
              <div className="absolute -bottom-2 -right-2 w-8 h-8 bg-surface rounded-full flex items-center justify-center shadow-lg animate-bounce border-2 border-[#fed7aa] text-[#ea580c]">
                 <MousePointer2 size={16} fill="currentColor" />
              </div>
            </div>
          </button>

          <section className="col-span-2 rounded-[2rem] bg-surface border border-[#fecaca] shadow-md p-4 space-y-3 ring-1 ring-[#fee2e2]">
            <div className="flex items-start gap-3">
              <div
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ring-1"
                style={{ background: '#fef2f2', color: '#dc2626', borderColor: '#fecaca' }}
              >
                <CreditCard size={22} />
              </div>
              <div className="min-w-0 flex-1 pt-0.5">
                <p className="text-[10px] font-black uppercase tracking-widest text-[#b91c1c]">
                  Thanh toán
                </p>
                <p className="text-sm font-black text-stone-900 leading-tight">
                  Gọi thu ngân và chọn hình thức
                </p>
                <p className="text-[10px] font-semibold text-stone-500 mt-1 leading-snug">
                  Báo ngay tới quầy — có thể xem QR VietQR nếu chọn chuyển khoản.
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={!!sessionError || callingPayment || paymentCooldownLeft > 0}
              onClick={() => void submitCallPayment(undefined)}
              className="w-full h-12 rounded-2xl text-white text-xs font-black uppercase tracking-widest shadow-lg active:scale-[0.99] transition-all disabled:opacity-45 disabled:pointer-events-none flex items-center justify-center gap-2 ring-1 ring-[#fca5a5]"
              style={{ background: 'linear-gradient(90deg, #ef4444 0%, #dc2626 100%)' }}
            >
              {callingPayment ? (
                <Loader2 size={18} className="animate-spin text-white" />
              ) : paymentCooldownLeft > 0 ? (
                `Chờ ${paymentCooldownLeft}s`
              ) : (
                <>Gọi thanh toán</>
              )}
            </button>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                disabled={!!sessionError || callingPayment || paymentCooldownLeft > 0}
                onClick={() => void submitCallPayment('at_table')}
                className="flex flex-col items-center justify-center gap-1 rounded-2xl border-2 border-[#22c55e] py-3 px-1 active:scale-[0.98] transition-all disabled:opacity-45 shadow-sm"
                style={{ background: '#ecfdf5' }}
              >
                <Store size={18} className="text-[#15803d]" />
                <span className="text-[9px] font-black text-[#14532d] uppercase tracking-tight text-center leading-tight">
                  Tại bàn
                </span>
              </button>
              <button
                type="button"
                disabled={!!sessionError || callingPayment || paymentCooldownLeft > 0}
                onClick={() => void submitCallPayment('bank_qr')}
                className="flex flex-col items-center justify-center gap-1 rounded-2xl border-2 border-[#22c55e] py-3 px-1 active:scale-[0.98] transition-all disabled:opacity-45 shadow-sm"
                style={{ background: '#ecfdf5' }}
              >
                <QrCode size={18} className="text-[#15803d]" />
                <span className="text-[9px] font-black text-[#14532d] uppercase tracking-tight text-center leading-tight">
                  VietQR
                </span>
              </button>
              <button
                type="button"
                disabled={!!sessionError || callingPayment || paymentCooldownLeft > 0}
                onClick={() => void submitCallPayment('sui_crypto')}
                className="flex flex-col items-center justify-center gap-1 rounded-2xl border-2 border-violet-400 py-3 px-1 active:scale-[0.98] transition-all disabled:opacity-45 shadow-sm"
                style={{ background: '#f5f3ff' }}
              >
                <Wallet size={18} className="text-violet-700" />
                <span className="text-[9px] font-black text-violet-950 uppercase tracking-tight text-center leading-tight">
                  Sui
                </span>
              </button>
            </div>

            <div
              className="flex items-center justify-between gap-3 rounded-2xl border-2 border-dashed border-[#facc15] bg-[#fefce8] px-3 py-2.5 ring-1 ring-[#fef08a]/80"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Coins size={18} className="text-[#ca8a04] shrink-0" />
                <div className="min-w-0">
                  <p className="text-[10px] font-black uppercase tracking-wider text-[#854d0e]">
                    Ưu đãi và tích điểm
                  </p>
                  <p className="text-[11px] font-bold text-[#713f12] truncate">
                    Thanh toán kèm đổi điểm
                  </p>
                </div>
              </div>
              <div className="flex flex-col gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={openLoyaltyModal}
                  disabled={!!sessionError || loyaltyCooldownLeft > 0}
                  className="text-[10px] font-black uppercase disabled:opacity-40 px-2 py-1 rounded-lg bg-[#fef08a] hover:bg-[#fde047] text-[#713f12]"
                >
                  {loyaltyCooldownLeft > 0 ? `${loyaltyCooldownLeft}s` : 'Tích điểm ›'}
                </button>
                <button
                  type="button"
                  onClick={() => setSuiRedeemOpen(true)}
                  disabled={loyaltyCooldownLeft > 0}
                  className="text-[10px] font-black uppercase disabled:opacity-40 px-2 py-1 rounded-lg bg-violet-100 hover:bg-violet-200 text-violet-950"
                >
                  Đổi quà
                </button>
              </div>
            </div>
          </section>

          <button
            type="button"
            onClick={handleCallStaff}
            disabled={callingStaff || cooldownLeft > 0}
            className={`h-28 rounded-3xl shadow-lg active:scale-[0.95] transition-all flex flex-col items-center justify-center gap-2 border-2 ${
              callSuccess
                ? 'bg-[#ecfdf5] border-[#22c55e] text-[#15803d]'
                : 'border-[#f87171] shadow-md'
            }`}
            style={
              callSuccess
                ? undefined
                : { background: '#fef2f2', color: '#b91c1c' }
            }
          >
            {callingStaff ? (
              <Loader2 size={24} className="animate-spin text-[#ef4444]" />
            ) : callSuccess ? (
              <Sparkles size={24} className="text-[#15803d]" />
            ) : (
              <PhoneCall size={24} className="text-[#dc2626]" />
            )}
            <span
              className={`text-[11px] font-black uppercase tracking-tighter ${
                callSuccess ? 'text-[#15803d]' : 'text-[#b91c1c]'
              }`}
            >
              {callSuccess ? 'Đã gọi' : cooldownLeft > 0 ? `Chờ ${cooldownLeft}s` : 'Gọi nhân viên'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowReviewModal(true)}
            className="h-28 rounded-3xl shadow-lg active:scale-[0.95] transition-all flex flex-col items-center justify-center gap-2 border-2 border-[#eab308]"
            style={{ background: '#fefce8', color: '#854d0e' }}
          >
            <MessageSquare size={24} className="text-[#ca8a04]" />
            <span className="text-xs font-black uppercase tracking-tighter text-[#713f12]">Đánh giá quán</span>
          </button>
        </div>
        
        {/* ─── SHOP INFO ─── */}
        {(merchantInfo?.address || merchantInfo?.phone) && (
          <section className="mt-8 animate-in fade-in slide-in-from-bottom-4 duration-700 delay-150">
             <div className="bg-surface rounded-[2rem] p-6 shadow-premium-sm border border-stone-100/50 flex flex-col gap-5">
                <div className="flex items-center gap-2">
                   <div className="w-1.5 h-1.5 bg-orange-300 rounded-full animate-pulse" />
                   <h3 className="text-[10px] font-black text-stone-400 uppercase tracking-[0.2em]">Thông tin cửa hàng</h3>
                </div>
                
                <div className="space-y-4">
                  {merchantInfo.address && (
                    <div className="flex items-start gap-4">
                       <div className="w-10 h-10 rounded-2xl bg-indigo-50 flex items-center justify-center text-indigo-500 shrink-0">
                          <MapPin size={18} />
                       </div>
                       <div className="min-w-0">
                          <p className="text-[10px] font-black text-stone-300 uppercase tracking-widest mb-1 leading-none">Địa chỉ quán</p>
                          <p className="text-[13px] font-bold text-stone-600 leading-snug">{merchantInfo.address}</p>
                       </div>
                    </div>
                  )}

                  {merchantInfo.phone && (
                    <div className="flex items-start gap-4">
                       <div className="w-10 h-10 rounded-2xl bg-emerald-50 flex items-center justify-center text-emerald-500 shrink-0">
                          <Phone size={16} />
                       </div>
                       <div className="min-w-0">
                          <p className="text-[10px] font-black text-stone-300 uppercase tracking-widest mb-1 leading-none">Số điện thoại</p>
                          <p className="text-[14px] font-black text-stone-800">{merchantInfo.phone}</p>
                       </div>
                    </div>
                  )}
                </div>
             </div>
          </section>
        )}

        {/* ─── FEATURED PRODUCTS ─── */}
        {renderProductSection()}

        {/* ─── FOOTER INFO ─── */}
        <div className="mt-12 text-center pb-8">
          <p className="text-[10px] font-bold text-stone-400 uppercase tracking-[0.2em] mb-4">Trải nghiệm dịch vụ số bởi Sui Cafe</p>
          <div className="flex justify-center gap-6 opacity-30">
            <Sparkles size={16} />
            <UtensilsCrossed size={16} />
            <Heart size={16} />
          </div>
        </div>
      </div>

      {/* ─── CALL TO ACTION FLOATING ─── */}
      <div className="fixed bottom-6 left-0 right-0 px-6 z-50 max-w-lg mx-auto w-full pointer-events-none [&_button]:pointer-events-auto">
        <button
          type="button"
          onClick={() => navigate(`/order/${resolvedMerchantId}/${tableId}/menu`)}
          className="w-full h-14 rounded-2xl shadow-2xl flex items-center justify-center gap-3 font-black text-sm active:scale-[0.98] transition-all text-white ring-2 ring-[#fdba74]"
          style={{ background: 'linear-gradient(90deg, #f97316 0%, #ea580c 100%)' }}
        >
          Xem thực đơn & đặt món
          <ChevronRight size={18} />
        </button>
      </div>

      <ReviewModal
        merchantId={resolvedMerchantId}
        tableId={tableId || ''}
        isOpen={showReviewModal}
        onClose={() => setShowReviewModal(false)}
      />
    </div>
    {billPayQrPortal}
    {loyaltyModal}
    <SuiLoyaltyRedeemModal
      open={suiRedeemOpen}
      onClose={() => setSuiRedeemOpen(false)}
      merchantId={resolvedMerchantId}
      initialPhone={typeof localStorage !== 'undefined' ? localStorage.getItem('guest_phone') || undefined : undefined}
    />
    </>
  );
};
