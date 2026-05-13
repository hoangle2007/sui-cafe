/** Số SUI quy ước cho bước xác minh thanh toán on-chain (mặc định 0.001 SUI). */
const DEFAULT_SUI = '0.001';

function trimEnv(): string {
  return process.env.SUI_FIXED_PAYMENT_SUI?.trim() || DEFAULT_SUI;
}

/** Parse chuỗi SUI (vd. "0.001") sang mist, tránh sai số float. */
export function parseSuiStringToMist(suiStr: string): bigint {
  const s = suiStr.trim();
  if (!s) return 1_000_000n;
  const neg = s.startsWith('-');
  const rest = neg ? s.slice(1) : s;
  const [wholeRaw, fracRaw = ''] = rest.split('.');
  const whole = BigInt(wholeRaw || '0');
  const fracPadded = (fracRaw + '000000000').slice(0, 9);
  const frac = BigInt(fracPadded || '0');
  const v = whole * 1_000_000_000n + frac;
  return neg ? -v : v;
}

export function getSuiFixedPaymentMist(): bigint {
  const m = parseSuiStringToMist(trimEnv());
  return m > 0n ? m : 1_000_000n;
}

/** Chuỗi hiển thị (giữ dạng env nếu hợp lệ). */
export function getSuiFixedPaymentSuiDisplay(): string {
  const t = trimEnv();
  const m = parseSuiStringToMist(t);
  if (m <= 0n) return DEFAULT_SUI;
  return t;
}
