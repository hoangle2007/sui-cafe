/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUI_RECEIVE_ADDRESS?: string;
  /** `mainnet` | `testnet` | `devnet` | `localnet` — mặc định testnet khi không set. */
  readonly VITE_SUI_NETWORK?: string;
  readonly VITE_SOLANA_RECEIVE_ADDRESS?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
