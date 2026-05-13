/** Mặc định đồng bộ với backend `SUI_FIXED_PAYMENT_SUI` (0.001 SUI = 1_000_000 mist). */
export const FALLBACK_SUI_PAYMENT_FIXED_SUI = '0.001';
export const FALLBACK_SUI_PAYMENT_FIXED_MIST = '1000000';

export type SuiClusterId = 'mainnet' | 'testnet' | 'devnet' | 'localnet';

function normCluster(raw: string | undefined): SuiClusterId {
  const v = (raw || 'testnet').trim().toLowerCase();
  if (v === 'mainnet' || v === 'testnet' || v === 'devnet' || v === 'localnet') return v;
  return 'testnet';
}

/** Mạng Sui cho UI / explorer (ưu tiên `VITE_SUI_NETWORK`, mặc định testnet). */
export function getClientSuiNetwork(): SuiClusterId {
  return normCluster(import.meta.env.VITE_SUI_NETWORK as string | undefined);
}

/** Chuỗi từ API loyalty-hub — nếu không hợp lệ thì theo `VITE_SUI_NETWORK`. */
export function resolveSuiClusterId(override?: string | null): SuiClusterId {
  const v = (override ?? '').trim().toLowerCase();
  if (v === 'mainnet' || v === 'testnet' || v === 'devnet' || v === 'localnet') return v;
  return getClientSuiNetwork();
}

/** Suiscan chỉ có mainnet | testnet | devnet (localnet dùng devnet để xem gần đúng). */
export function suiscanClusterSegment(net: SuiClusterId): 'mainnet' | 'testnet' | 'devnet' {
  if (net === 'mainnet') return 'mainnet';
  if (net === 'devnet' || net === 'localnet') return 'devnet';
  return 'testnet';
}

export function suiscanAccountUrl(address: string, net: SuiClusterId = getClientSuiNetwork()): string {
  const seg = suiscanClusterSegment(net);
  return `https://suiscan.xyz/${seg}/account/${encodeURIComponent(address)}`;
}

export function suiscanTxUrl(digest: string, net: SuiClusterId = getClientSuiNetwork()): string {
  const seg = suiscanClusterSegment(net);
  return `https://suiscan.xyz/${seg}/tx/${encodeURIComponent(digest)}`;
}

/** Nhãn hiển thị tiếng Việt ngắn. */
export function suiNetworkLabelVi(net: SuiClusterId): string {
  switch (net) {
    case 'mainnet':
      return 'mainnet';
    case 'testnet':
      return 'testnet';
    case 'devnet':
      return 'devnet';
    case 'localnet':
      return 'localnet';
    default:
      return net;
  }
}

/**
 * Slush Web — thêm query để gợi ý mạng (Slush có thể bỏ qua tham số lạ; vẫn mở được ví web).
 * Trình duyệt không cho phép mở trực tiếp `chrome-extension://` từ trang web.
 */
export function slushWebAppUrl(net: SuiClusterId = getClientSuiNetwork()): string {
  const base = 'https://my.slush.app/';
  const q = new URLSearchParams();
  q.set('network', net);
  q.set('chain', `sui:${net}`);
  return `${base}?${q.toString()}`;
}

/** Mở Slush Web trong tab mới — gọi trong handler click / đầu hàm async trước `await` để tránh popup blocker. */
export function openSlushWebWalletTab(net: SuiClusterId = getClientSuiNetwork()): void {
  const u = slushWebAppUrl(net);
  try {
    window.open(u, '_blank', 'noopener,noreferrer');
  } catch {
    /* ignore */
  }
}

/** Địa chỉ ví nhận SUI mặc định (public) — khi chưa set `VITE_SUI_RECEIVE_ADDRESS`. Trùng backend `SUI_DEFAULT_TREASURY_ADDRESS`. */
const FALLBACK_SUI_RECEIVE =
  '0xe57d80b50b31222d73564c2bccb3b1777c50e17c205f941c2c372437fc82c8b0';

/**
 * Địa chỉ nhận tiền on-chain (public). Ưu tiên env Vite; không set thì dùng ví cố định dự án.
 */
export function getSuiReceiveAddress(): string {
  const v = (import.meta.env.VITE_SUI_RECEIVE_ADDRESS as string | undefined)?.trim();
  return v || FALLBACK_SUI_RECEIVE;
}

export function getSolanaReceiveAddress(): string | null {
  const v = (import.meta.env.VITE_SOLANA_RECEIVE_ADDRESS as string | undefined)?.trim();
  return v || null;
}

export function solscanAccountUrl(address: string): string {
  return `https://solscan.io/account/${encodeURIComponent(address)}`;
}

/** QR chỉ chứa địa chỉ ví — khách quét bằng camera ví để điền người nhận. */
export function walletAddressQrImageUrl(address: string, size = 200): string {
  return `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&ecc=M&margin=10&data=${encodeURIComponent(address)}`;
}

/** Surf Wallet — ví Sui có đăng nhập Google / Testnet (khách tự cài & đăng nhập; web không điều khiển được). */
export const SURF_LINKS = {
  chromeExtension:
    'https://chromewebstore.google.com/detail/surf-wallet/emeeapjkbcbpbpgaagfchmcgglmebnen',
  docs: 'https://docs.surf.tech/getting-started/download',
} as const;

/** Liên kết chính thức Slush (Sui Wallet) — mở cửa hàng / web app / extension. */
export const SLUSH_LINKS = {
  chromeExtension:
    'https://chromewebstore.google.com/detail/sui-wallet/opcgpfmipidbgpenhmajoajpbobppdil',
  ios: 'https://apps.apple.com/us/app/slush-wallet/id6476572140',
  android: 'https://play.google.com/store/apps/details?id=com.mystenlabs.suiwallet',
  webApp: 'https://my.slush.app/',
} as const;

export const PHANTOM_LINKS = {
  chromeExtension:
    'https://chromewebstore.google.com/detail/phantom/bfnaelmomeimhlpmgjnjophhpkkoljpa',
  download: 'https://phantom.app/download',
} as const;
