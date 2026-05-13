import React from 'react';
import toast from 'react-hot-toast';
import { Copy, ExternalLink, ShieldCheck } from 'lucide-react';
import {
  getSuiReceiveAddress,
  getSolanaReceiveAddress,
  walletAddressQrImageUrl,
  suiscanAccountUrl,
  solscanAccountUrl,
  SLUSH_LINKS,
  SURF_LINKS,
  PHANTOM_LINKS,
  FALLBACK_SUI_PAYMENT_FIXED_MIST,
  FALLBACK_SUI_PAYMENT_FIXED_SUI,
  openSlushWebWalletTab,
  slushWebAppUrl,
  suiNetworkLabelVi,
  resolveSuiClusterId,
  type SuiClusterId,
} from '../lib/cryptoTreasury';

type Props = {
  /** Gợi ý ghi trong memo chuyển tiền (vd. mã đơn, bàn). */
  memoHint?: string;
  compact?: boolean;
  /** Ghi đè địa chỉ ví Sui (vd. từ API loyalty-hub). */
  suiTreasuryOverride?: string | null;
  /** Ghi đè địa chỉ ví Solana (vd. từ cài đặt merchant). */
  solTreasuryOverride?: string | null;
  /** Từ loyalty-hub: mức SUI tối thiểu khi verify on-chain. */
  fixedPaymentSui?: string | null;
  fixedPaymentMist?: string | null;
  /** `mainnet` | `testnet` | … — từ loyalty-hub; không set thì theo `VITE_SUI_NETWORK`. */
  suiNetwork?: string | null;
};

export const CryptoTreasuryPanel: React.FC<Props> = ({
  memoHint,
  compact,
  suiTreasuryOverride,
  solTreasuryOverride,
  fixedPaymentSui,
  fixedPaymentMist,
  suiNetwork: suiNetworkProp,
}) => {
  const net: SuiClusterId = resolveSuiClusterId(suiNetworkProp);
  const netLabel = suiNetworkLabelVi(net);
  const suiAddr = (suiTreasuryOverride?.trim() || getSuiReceiveAddress()).trim();
  const fixedSui = (fixedPaymentSui?.trim() || FALLBACK_SUI_PAYMENT_FIXED_SUI).trim();
  const fixedMist = (fixedPaymentMist?.trim() || FALLBACK_SUI_PAYMENT_FIXED_MIST).trim();
  const solAddr = (solTreasuryOverride?.trim() || getSolanaReceiveAddress() || '').trim();

  const copyText = (label: string, text: string) => {
    void navigator.clipboard.writeText(text).then(
      () => toast.success(`Đã copy ${label}`),
      () => toast.error('Không copy được — thử chọn tay'),
    );
  };

  const memoBlock =
    memoHint && memoHint.trim() ? (
      <p
        className={
          compact
            ? 'text-[10px] font-bold text-stone-600 bg-stone-100 rounded-lg px-2 py-1.5'
            : 'text-xs font-bold text-stone-700 bg-violet-50 border border-violet-100 rounded-lg px-3 py-2'
        }
      >
        Gợi ý memo / note: <span className="font-mono text-stone-900">{memoHint.trim()}</span>
      </p>
    ) : null;

  return (
    <div className={compact ? 'space-y-3' : 'space-y-5'}>
      <div className="rounded-xl border border-violet-200 bg-gradient-to-br from-violet-50/80 to-surface p-4 space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <p className="text-xs font-black uppercase tracking-widest text-violet-900">
            Sui (SUI){' '}
            <span className="rounded-md bg-violet-200/80 text-violet-950 px-1.5 py-0.5 text-[9px]">
              {netLabel}
            </span>
          </p>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => openSlushWebWalletTab(net)}
              className="text-[10px] font-bold text-white bg-violet-600 hover:bg-violet-700 rounded-lg px-2 py-1 inline-flex items-center gap-0.5"
            >
              Mở Slush Web <ExternalLink className="w-3 h-3" />
            </button>
            <a
              href={slushWebAppUrl(net)}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[10px] font-bold text-violet-700 hover:underline"
              title="Mở trong tab mới (chuột phải → tab mới)"
            >
              Link
            </a>
          </div>
        </div>
        <p className="text-[9px] text-stone-600 leading-snug border-l-2 border-violet-300 pl-2">
          Trình duyệt <strong>không</strong> cho phép trang web mở trực tiếp file tiện ích Slush — dùng nút “Mở Slush
          Web” (tab mới) hoặc cài tiện ích rồi ghim biểu tượng puzzle.
        </p>
        <p className="text-[9px] text-stone-600 leading-snug border-l-2 border-sky-400 pl-2">
          <strong>Surf Wallet</strong>: cài tiện ích Chrome → mở Surf → chọn <strong>Testnet</strong> → đăng nhập
          Google trong extension. Trang quán <strong>không thể</strong> tự đăng nhập Google hay nhảy thẳng tab
          Home/Send thay bạn (giới hạn bảo mật trình duyệt).
        </p>
        <div
          className={
            compact
              ? 'rounded-lg border border-amber-200/90 bg-amber-50/50 px-2.5 py-2 space-y-1.5'
              : 'rounded-lg border border-amber-200/90 bg-amber-50/50 px-3 py-2.5 space-y-2'
          }
        >
          <p
            className={
              compact
                ? 'text-[9px] font-black uppercase tracking-widest text-amber-950 flex items-center gap-1'
                : 'text-[10px] font-black uppercase tracking-widest text-amber-950 flex items-center gap-1'
            }
          >
            <ShieldCheck className={compact ? 'w-3 h-3' : 'w-3.5 h-3.5 shrink-0'} />
            Cam kết minh bạch & an toàn
          </p>
          <ul
            className={
              compact
                ? 'text-[9px] text-stone-800 space-y-1 list-disc pl-3.5 marker:text-amber-700 leading-snug'
                : 'text-[10px] text-stone-800 space-y-1.5 list-disc pl-4 marker:text-amber-700'
            }
          >
            <li>
              Hệ thống <strong>không</strong> lưu private key và <strong>không</strong> ký thay bạn — chỉ đọc giao dịch
              công khai trên Sui <strong>{netLabel}</strong> qua digest.
            </li>
            <li>
              Ngưỡng nhận tối thiểu để xác nhận thanh toán:{' '}
              <strong className="font-mono text-stone-950">{fixedSui} SUI</strong> ({fixedMist} mist). Có thể gửi
              thêm để trừ phí gas / làm tròn theo ví.
            </li>
            <li>Địa chỉ nhận phải trùng địa chỉ quán hiển thị bên dưới (đối chiếu ký tự trước khi gửi).</li>
          </ul>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => copyText('mức SUI cố định', fixedSui)}
              className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-surface/90 text-amber-950 text-[9px] font-black uppercase tracking-wide px-2 py-1"
            >
              <Copy className="w-3 h-3" />
              Copy {fixedSui} SUI
            </button>
          </div>
        </div>
        <div
          className={
            compact
              ? 'rounded-lg border border-violet-200 bg-white/70 px-2.5 py-2 space-y-1.5'
              : 'rounded-lg border border-violet-200 bg-white/70 px-3 py-2.5 space-y-2'
          }
        >
          <p
            className={
              compact
                ? 'text-[9px] font-black text-violet-950 uppercase tracking-widest'
                : 'text-[10px] font-black text-violet-950 uppercase tracking-widest'
            }
          >
            Thanh toán thực tế với Slush
          </p>
          <ol
            className={
              compact
                ? 'text-[9px] text-stone-800 space-y-0.5 list-decimal pl-3.5 leading-snug'
                : 'text-[10px] text-stone-800 space-y-1 list-decimal pl-4'
            }
          >
            <li>
              Cài <strong>tiện ích Slush</strong> (Sui Wallet) trên trình duyệt — nút “Cài Slush (Chrome)” bên dưới.
            </li>
            <li>
              Ghim tiện ích (puzzle) → mở Slush → chọn mạng <strong>{netLabel}</strong> → <strong>Gửi (Send)</strong>.
            </li>
            <li>
              Dán địa chỉ nhận, nhập <strong className="font-mono">{fixedSui} SUI</strong>, thêm memo nếu quán yêu cầu.
            </li>
            <li>
              Sau khi gửi: mở giao dịch trên Suiscan / Slush, sao chép <strong>digest</strong> để dán vào ô xác minh
              trên màn hình đơn.
            </li>
          </ol>
          <div className="flex flex-wrap gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => openSlushWebWalletTab(net)}
              className="inline-flex items-center gap-1 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-[9px] font-black uppercase tracking-wide px-2.5 py-1.5"
            >
              Mở Slush Web <ExternalLink className="w-3 h-3" />
            </button>
            <a
              href={SLUSH_LINKS.chromeExtension}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-violet-300 bg-violet-50 text-violet-950 text-[9px] font-black uppercase tracking-wide px-2.5 py-1.5"
            >
              Cài Slush (Chrome) <ExternalLink className="w-3 h-3" />
            </a>
            <a
              href={slushWebAppUrl(net)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-violet-300 bg-white text-violet-950 text-[9px] font-black uppercase tracking-wide px-2.5 py-1.5"
            >
              Slush Web (tab) <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
        {memoBlock}
        {!suiAddr ? (
          <p className="text-[11px] font-bold text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
            Chưa có địa chỉ ví SUI. Đặt <span className="font-mono">VITE_SUI_RECEIVE_ADDRESS</span> (frontend) và{' '}
            <span className="font-mono">SUI_TREASURY_ADDRESS</span> hoặc treasury merchant (backend), cùng mạng{' '}
            <strong>{netLabel}</strong>.
          </p>
        ) : (
          <div className="flex flex-col sm:flex-row gap-4 items-center">
            <img
              src={walletAddressQrImageUrl(suiAddr, compact ? 140 : 180)}
              alt="QR địa chỉ Sui"
              className="rounded-xl border border-violet-100 bg-surface p-1 shrink-0"
            />
            <div className="flex-1 min-w-0 space-y-2 w-full">
              <p className="text-[10px] font-bold text-stone-500 uppercase tracking-wide">
                Địa chỉ nhận ({netLabel})
              </p>
              <p className="text-[11px] font-mono break-all text-stone-900 leading-snug">{suiAddr}</p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => copyText('địa chỉ Sui', suiAddr)}
                  className="inline-flex items-center gap-1 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-[10px] font-black uppercase tracking-wide px-3 py-2"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copy
                </button>
                <a
                  href={suiscanAccountUrl(suiAddr, net)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-violet-200 bg-surface hover:bg-violet-50 text-violet-900 text-[10px] font-black uppercase tracking-wide px-3 py-2"
                >
                  Suiscan <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          </div>
        )}
        <div className="flex flex-wrap gap-2 pt-1 border-t border-violet-100">
          <span className="text-[10px] font-bold text-stone-500 w-full sm:w-auto">Mở ví Sui:</span>
          <button
            type="button"
            onClick={() => openSlushWebWalletTab(net)}
            className="text-[10px] font-bold text-violet-700 underline-offset-2 hover:underline"
          >
            Slush Web ({netLabel})
          </button>
          <span className="text-stone-300">·</span>
          <a
            href={SLUSH_LINKS.chromeExtension}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[10px] font-bold text-violet-700 underline-offset-2 hover:underline"
          >
            Chrome / Brave / Edge
          </a>
          <span className="text-stone-300">·</span>
          <a
            href={SLUSH_LINKS.ios}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[10px] font-bold text-violet-700 underline-offset-2 hover:underline"
          >
            iOS (Slush)
          </a>
          <span className="text-stone-300">·</span>
          <a
            href={SLUSH_LINKS.android}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[10px] font-bold text-violet-700 underline-offset-2 hover:underline"
          >
            Android (Slush)
          </a>
          <span className="text-stone-300">·</span>
          <a
            href={SURF_LINKS.chromeExtension}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[10px] font-bold text-sky-800 underline-offset-2 hover:underline"
          >
            Surf (Chrome)
          </a>
        </div>
      </div>

      {solAddr ? (
        <div className="rounded-xl border border-sky-200 bg-gradient-to-br from-sky-50/80 to-surface p-4 space-y-3">
          <p className="text-xs font-black uppercase tracking-widest text-sky-900">Solana (SOL)</p>
          <div className="flex flex-col sm:flex-row gap-4 items-center">
            <img
              src={walletAddressQrImageUrl(solAddr, compact ? 140 : 180)}
              alt="QR địa chỉ Solana"
              className="rounded-xl border border-sky-100 bg-surface p-1 shrink-0"
            />
            <div className="flex-1 min-w-0 space-y-2 w-full">
              <p className="text-[11px] font-mono break-all text-stone-900 leading-snug">{solAddr}</p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => copyText('địa chỉ Solana', solAddr)}
                  className="inline-flex items-center gap-1 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-[10px] font-black uppercase tracking-wide px-3 py-2"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copy
                </button>
                <a
                  href={solscanAccountUrl(solAddr)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-surface hover:bg-sky-50 text-sky-900 text-[10px] font-black uppercase tracking-wide px-3 py-2"
                >
                  Solscan <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 pt-1 border-t border-sky-100">
            <span className="text-[10px] font-bold text-stone-500 w-full sm:w-auto">Ví Solana:</span>
            <a
              href={PHANTOM_LINKS.chromeExtension}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[10px] font-bold text-sky-800 underline-offset-2 hover:underline"
            >
              Phantom (trình duyệt)
            </a>
            <span className="text-stone-300">·</span>
            <a
              href={PHANTOM_LINKS.download}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[10px] font-bold text-sky-800 underline-offset-2 hover:underline"
            >
              Phantom (iOS / Android)
            </a>
          </div>
        </div>
      ) : !compact ? (
        <p className="text-[11px] text-stone-500">
          Chưa cấu hình ví Solana. Đặt <span className="font-mono">VITE_SOLANA_RECEIVE_ADDRESS</span>{' '}
          trong env để hiển thị địa chỉ nhận SOL.
        </p>
      ) : null}
    </div>
  );
};
