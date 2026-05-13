import React, { useEffect, useMemo, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import toast from 'react-hot-toast';
import api from '../lib/api';
import { buildVietQrUrl, type PaymentInfo } from '../lib/vietqr';
import { fetchLoyaltyHub, type LoyaltyHubResponse } from '../lib/loyaltyHub';
import { CryptoTreasuryPanel } from './CryptoTreasuryPanel';
import { openSlushWebWalletTab, resolveSuiClusterId } from '../lib/cryptoTreasury';
import { Button, Dialog, DialogContent, DialogHeader, DialogTitle } from './ui';

export type PaymentOrder = {
  id: number;
  tableNumber: string;
  totalPrice: string | number;
  customerPhone?: string;
};

type Props = {
  open: boolean;
  onClose: () => void;
  merchantId: string;
  order: PaymentOrder | null;
};

export const PaymentMethodModal: React.FC<Props> = ({ open, onClose, merchantId, order }) => {
  const [tab, setTab] = useState<'cash' | 'qr' | 'crypto'>('cash');
  const [cashReceived, setCashReceived] = useState('');
  const [paymentInfo, setPaymentInfo] = useState<PaymentInfo | null>(null);
  const [loyaltyInfo, setLoyaltyInfo] = useState<{ points: number } | null>(null);
  const [hubTreasury, setHubTreasury] = useState<string | null>(null);
  const [loyaltyHub, setLoyaltyHub] = useState<LoyaltyHubResponse | null>(null);
  const [suiDigest, setSuiDigest] = useState('');
  const [verifyingSui, setVerifyingSui] = useState(false);
  const socketRef = useRef<Socket | null>(null);

  const total = order ? Number(order.totalPrice) || 0 : 0;
  const receivedNum = parseFloat(String(cashReceived).replace(/[^\d.]/g, '')) || 0;
  const change = receivedNum - total;
  const basePts = Math.max(0, Math.floor(total / 1000));
  const mult = loyaltyHub?.loyaltyDoublePointsActive
    ? Math.max(2, Math.floor(Number(loyaltyHub.loyaltyDoubleMultiplier) || 2))
    : 1;
  const expectedPts = loyaltyHub?.loyaltyDoublePointsActive ? basePts * mult : basePts;

  useEffect(() => {
    if (!open || !merchantId) return;
    void (async () => {
      try {
        const { data } = await api.get<PaymentInfo>(`/merchants/${merchantId}/payment-info`);
        setPaymentInfo(data);
      } catch {
        setPaymentInfo(null);
      }
      try {
        const h = await fetchLoyaltyHub(merchantId);
        setLoyaltyHub(h);
        setHubTreasury(h?.suiTreasuryAddress?.trim() || null);
      } catch {
        setLoyaltyHub(null);
        setHubTreasury(null);
      }
    })();
  }, [open, merchantId]);

  useEffect(() => {
    if (!open || !merchantId || !order?.customerPhone) {
      setLoyaltyInfo(null);
      return;
    }
    void (async () => {
      try {
        const { data } = await api.get(`/orders/loyalty/account/${encodeURIComponent(order.customerPhone!)}`);
        setLoyaltyInfo({ points: Number(data?.points || 0) });
      } catch {
        setLoyaltyInfo(null);
      }
    })();
  }, [open, merchantId, order?.customerPhone]);

  useEffect(() => {
    if (!open) {
      socketRef.current?.disconnect();
      socketRef.current = null;
      return;
    }
    const isLocalhost =
      window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
    let socketUrl = isLocalhost
      ? window.location.origin
      : (import.meta as { env?: { VITE_API_URL?: string } }).env?.VITE_API_URL || '';
    if (socketUrl.endsWith('/api')) socketUrl = socketUrl.replace(/\/api$/, '');
    const token = localStorage.getItem('token');
    if (!token) return;
    const s = io(socketUrl, { auth: { token }, transports: ['websocket'] });
    socketRef.current = s;
    s.on('connect', () => {
      s.emit('joinMerchant', { merchantId });
    });
    return () => {
      s.disconnect();
      socketRef.current = null;
    };
  }, [open, merchantId]);

  const qrUrl = useMemo(() => {
    if (!order || !paymentInfo) return null;
    const addInfo = String(order.id);
    return buildVietQrUrl(paymentInfo, total, addInfo);
  }, [order, paymentInfo, total]);

  const confirmCash = async () => {
    if (!order) return;
    if (receivedNum < total) {
      toast.error('Số tiền nhận phải ≥ tổng đơn');
      return;
    }
    try {
      await api.patch(`/orders/${order.id}`, { status: 'paid', paymentMethod: 'cash' });
      toast.success('Đã xác nhận thanh toán tiền mặt');
      onClose();
    } catch (e: unknown) {
      const m = (e as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(m || 'Lỗi cập nhật đơn');
    }
  };

  const notifyTransfer = () => {
    if (!order || !socketRef.current?.connected) {
      toast.error('Chưa kết nối realtime');
      return;
    }
    socketRef.current.emit('paymentPendingVerification', {
      merchantId,
      orderId: order.id,
      tableNumber: order.tableNumber,
      amount: total,
    });
    toast(
      `💳 Khách bàn ${order.tableNumber} báo đã chuyển ${new Intl.NumberFormat('vi-VN').format(total)}₫ — Xác nhận?`,
      { duration: 12000 },
    );
  };

  const confirmTransferPaid = async () => {
    if (!order) return;
    try {
      await api.patch(`/orders/${order.id}`, { status: 'paid', paymentMethod: 'transfer' });
      toast.success('Đã xác nhận đã nhận tiền chuyển khoản');
      onClose();
    } catch (e: unknown) {
      const m = (e as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(m || 'Lỗi cập nhật đơn');
    }
  };

  const confirmSuiOnChain = async () => {
    if (!order) return;
    const d = suiDigest.trim();
    if (!d) {
      toast.error('Nhập digest giao dịch (tx) trên Sui');
      return;
    }
    setVerifyingSui(true);
    try {
      await api.post(`/orders/${order.id}/sui-verify`, { digest: d });
      toast.success('Đã xác minh on-chain — đơn đã thanh toán (SUI)');
      setSuiDigest('');
      onClose();
    } catch (e: unknown) {
      const m = (e as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(typeof m === 'string' ? m : 'Xác minh thất bại');
    } finally {
      setVerifyingSui(false);
    }
  };

  useEffect(() => {
    if (!open) {
      setTab('cash');
      setSuiDigest('');
      setVerifyingSui(false);
    }
  }, [open]);

  if (!order) return null;

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Thanh toán đơn #{order.id}</DialogTitle>
        </DialogHeader>
        <div className="grid grid-cols-3 gap-2 mb-4">
          <Button
            type="button"
            variant={tab === 'cash' ? 'default' : 'outline'}
            className="text-xs px-2"
            onClick={() => setTab('cash')}
          >
            Tiền mặt
          </Button>
          <Button
            type="button"
            variant={tab === 'qr' ? 'default' : 'outline'}
            className="text-xs px-2"
            onClick={() => setTab('qr')}
          >
            VietQR
          </Button>
          <Button
            type="button"
            variant={tab === 'crypto' ? 'default' : 'outline'}
            className="text-xs px-2"
            onClick={() => {
              setTab('crypto');
              openSlushWebWalletTab(resolveSuiClusterId(loyaltyHub?.suiNetwork));
            }}
          >
            SUI / SOL
          </Button>
        </div>

        {tab === 'cash' && (
          <div className="space-y-3">
            <p className="text-sm text-slate-600">
              Tổng phải thu:{' '}
              <strong>{new Intl.NumberFormat('vi-VN').format(total)}₫</strong>
            </p>
            <p className="text-xs text-slate-500">
              Điểm dự kiến cộng: <strong>+{expectedPts}</strong>
              {loyaltyHub?.loyaltyDoublePointsActive ? (
                <span className="text-amber-700"> (x{mult})</span>
              ) : null}
              {order.customerPhone && loyaltyInfo ? (
                <> (hiện có: {loyaltyInfo.points})</>
              ) : null}
            </p>
            <label className="block text-xs font-bold text-slate-500 uppercase">Tiền khách đưa</label>
            <input
              className="w-full border rounded-lg px-3 py-2 text-lg font-black"
              value={cashReceived}
              onChange={(e) => setCashReceived(e.target.value)}
              placeholder="0"
            />
            <p className="text-sm">
              Tiền thừa:{' '}
              <strong className={change >= 0 ? 'text-emerald-600' : 'text-rose-600'}>
                {new Intl.NumberFormat('vi-VN').format(Math.max(0, change))}₫
              </strong>
            </p>
            <Button className="w-full" onClick={() => void confirmCash()}>
              Xác nhận
            </Button>
          </div>
        )}

        {tab === 'qr' && (
          <div className="space-y-3">
            {!paymentInfo?.bankAccount ? (
              <p className="text-rose-600 font-medium">Chưa cài đặt thông tin thanh toán</p>
            ) : (
              <>
                {qrUrl ? (
                  <img src={qrUrl} alt="VietQR" className="w-full max-w-xs mx-auto rounded-lg border" />
                ) : null}
                <div className="text-sm space-y-1 bg-surface-container-low rounded-lg p-3">
                  <p>
                    <span className="text-slate-500">Ngân hàng:</span>{' '}
                    <strong>{paymentInfo.bankName}</strong>
                  </p>
                  <p>
                    <span className="text-slate-500">Số TK:</span>{' '}
                    <strong>{paymentInfo.bankAccount}</strong>
                  </p>
                  <p>
                    <span className="text-slate-500">Chủ TK:</span>{' '}
                    <strong>{paymentInfo.bankOwner}</strong>
                  </p>
                  <p>
                    <span className="text-slate-500">Số tiền:</span>{' '}
                    <strong>{new Intl.NumberFormat('vi-VN').format(total)}₫</strong>
                  </p>
                  <p>
                    <span className="text-slate-500">Nội dung CK:</span>{' '}
                    <strong>{order.id}</strong>
                  </p>
                  <p>
                    <span className="text-slate-500">Điểm dự kiến:</span>{' '}
                    <strong>+{expectedPts}</strong>
                    {loyaltyHub?.loyaltyDoublePointsActive ? (
                      <span className="text-amber-700"> (x{mult})</span>
                    ) : null}
                  </p>
                </div>
                <Button variant="outline" className="w-full" onClick={notifyTransfer}>
                  Đã chuyển khoản
                </Button>
                <Button className="w-full" onClick={() => void confirmTransferPaid()}>
                  Xác nhận đã nhận tiền
                </Button>
              </>
            )}
          </div>
        )}

        {tab === 'crypto' && (
          <div className="space-y-3">
            <p className="text-sm text-slate-600">
              Gửi <strong className="font-mono">{loyaltyHub?.suiPaymentFixedSui ?? '0.001'} SUI</strong> tới địa chỉ
              quán (mạng <strong>{loyaltyHub?.suiNetwork ?? 'testnet'}</strong>). Sau khi giao dịch thành công, dán{' '}
              <strong>digest</strong> — backend chỉ đọc on-chain qua RPC cùng mạng, không giữ private key; ngưỡng tối
              thiểu: <span className="font-mono">{loyaltyHub?.suiPaymentFixedMist ?? '1000000'}</span> mist.
            </p>
            {loyaltyHub?.loyaltyCustomerPolicyText?.trim() ? (
              <p className="text-[11px] text-slate-600 bg-slate-100 rounded-lg p-2 border border-slate-200">
                {loyaltyHub.loyaltyCustomerPolicyText.trim()}
              </p>
            ) : null}
            <CryptoTreasuryPanel
              memoHint={`Đơn #${order.id} — ${new Intl.NumberFormat('vi-VN').format(total)}₫ tương đương token`}
              suiTreasuryOverride={hubTreasury}
              solTreasuryOverride={loyaltyHub?.solTreasuryAddress}
              fixedPaymentSui={loyaltyHub?.suiPaymentFixedSui}
              fixedPaymentMist={loyaltyHub?.suiPaymentFixedMist}
              suiNetwork={loyaltyHub?.suiNetwork}
            />
            <label className="block text-xs font-bold text-slate-500 uppercase">Digest giao dịch Sui</label>
            <input
              className="w-full border rounded-lg px-3 py-2 text-sm font-mono"
              value={suiDigest}
              onChange={(e) => setSuiDigest(e.target.value)}
              placeholder="VD: 4vJ9U1b…"
              autoComplete="off"
            />
            <Button
              className="w-full bg-violet-600 hover:bg-violet-700"
              disabled={verifyingSui}
              onClick={() => void confirmSuiOnChain()}
            >
              {verifyingSui ? 'Đang xác minh…' : 'Xác minh on-chain & thanh toán'}
            </Button>
            <Button variant="outline" className="w-full" onClick={notifyTransfer}>
              Khách báo đã gửi crypto
            </Button>
            <Button className="w-full" onClick={() => void confirmTransferPaid()}>
              Xác nhận đã nhận (đối chiếu tay)
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};
