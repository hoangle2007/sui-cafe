/**
 * Xác minh giao dịch Sui qua JSON-RPC (mạng theo `SUI_NETWORK` / `SUI_RPC_URL`), không cần SDK.
 * @see https://docs.sui.io/sui-api-ref#sui_gettransactionblock
 */
import { getEffectiveSuiRpcUrl } from './sui-network';

function normAddr(a: string): string {
  const s = String(a || '')
    .trim()
    .toLowerCase();
  if (!s) return '';
  return s.startsWith('0x') ? s : `0x${s}`;
}

export type SuiVerifyResult = {
  ok: true;
  amountMist: string;
  digest: string;
};

export async function verifySuiPaymentToRecipient(params: {
  digest: string;
  recipientAddress: string;
  minMistPositive: bigint;
  rpcUrl?: string;
}): Promise<SuiVerifyResult> {
  const rpc = (params.rpcUrl || getEffectiveSuiRpcUrl()).trim();
  const digest = String(params.digest || '').trim();
  if (!digest) throw new Error('Thiếu digest giao dịch');
  const want = normAddr(params.recipientAddress);
  if (!want || want.length < 10) throw new Error('Địa chỉ ví nhận không hợp lệ');

  const body = {
    jsonrpc: '2.0',
    id: 1,
    method: 'sui_getTransactionBlock',
    params: [
      digest,
      {
        showInput: false,
        showRawInput: false,
        showEffects: true,
        showEvents: false,
        showObjectChanges: false,
        showBalanceChanges: true,
      },
    ],
  };

  const res = await fetch(rpc, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    throw new Error(`RPC HTTP ${res.status}`);
  }
  const json = (await res.json()) as {
    error?: { message?: string };
    result?: {
      effects?: { status?: { status?: string } };
      balanceChanges?: Array<{
        owner?: unknown;
        coinType?: string;
        amount?: string;
      }>;
    };
  };
  if (json.error?.message) {
    throw new Error(json.error.message);
  }
  const result = json.result;
  if (!result) throw new Error('RPC không trả kết quả');
  const st = result.effects?.status?.status;
  if (st !== 'success') {
    throw new Error(`Giao dịch không thành công (status: ${st ?? 'unknown'})`);
  }

  const changes = result.balanceChanges || [];
  for (const ch of changes) {
    const owner = ch.owner as { AddressOwner?: string } | string | null | undefined;
    const addr =
      owner && typeof owner === 'object' && 'AddressOwner' in owner
        ? normAddr(String(owner.AddressOwner))
        : '';
    if (!addr || addr !== want) continue;
    const coin = String(ch.coinType || '');
    if (!coin.includes('::sui::SUI')) continue;
    const raw = String(ch.amount || '0').trim();
    const amt = BigInt(raw.startsWith('-') ? raw.slice(1) : raw);
    if (amt >= params.minMistPositive) {
      return { ok: true, amountMist: amt.toString(), digest };
    }
  }

  throw new Error('Không thấy chuyển SUI vào đúng ví nhận (hoặc số MIST nhỏ hơn ngưỡng).');
}
