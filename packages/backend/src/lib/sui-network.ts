/** Cluster Sui dùng cho RPC + trả về loyalty-hub (đồng bộ với `VITE_SUI_NETWORK` trên frontend). */
export type SuiCluster = 'mainnet' | 'testnet' | 'devnet' | 'localnet';

export function getSuiClusterFromEnv(): SuiCluster {
  const raw = (process.env.SUI_NETWORK || 'testnet').trim().toLowerCase();
  if (raw === 'mainnet' || raw === 'testnet' || raw === 'devnet' || raw === 'localnet') {
    return raw;
  }
  return 'testnet';
}

export function defaultRpcUrlForCluster(c: SuiCluster): string {
  switch (c) {
    case 'mainnet':
      return 'https://fullnode.mainnet.sui.io:443';
    case 'testnet':
      return 'https://fullnode.testnet.sui.io:443';
    case 'devnet':
      return 'https://fullnode.devnet.sui.io:443';
    case 'localnet':
      return (process.env.SUI_LOCALNET_RPC_URL || 'http://127.0.0.1:9000').trim();
    default:
      return 'https://fullnode.testnet.sui.io:443';
  }
}

/** RPC thực tế: ưu tiên `SUI_RPC_URL`, không thì theo `SUI_NETWORK`. */
export function getEffectiveSuiRpcUrl(): string {
  const explicit = process.env.SUI_RPC_URL?.trim();
  if (explicit) return explicit;
  return defaultRpcUrlForCluster(getSuiClusterFromEnv());
}
