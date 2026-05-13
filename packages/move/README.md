# Sui Cafe — Move (Sui Testnet)

Smart contract **Move** cho mạng **Sui Testnet**. Framework Move lấy theo phiên bản **Sui CLI** khi chạy `sui move build` (file `Move.lock` ghim dependency).

## Yêu cầu

- [Sui CLI](https://docs.sui.io/guides/developer/getting-started/sui-install) (`sui --version`)

## Build

```bash
cd packages/move/suicafe
sui move build
```

## Publish lên Testnet

```bash
sui client switch --env testnet
sui client active-address   # ví có SUI testnet
cd packages/move/suicafe
sui client publish --gas-budget 100000000
```

Sau khi publish, lưu **Package ID** và **Object ID** của `InteractionLog` (shared) — có thể dùng cho PTB / SDK (`@mysten/sui`) sau.

Nên commit `Move.lock` cùng repo để đồng bộ dependency giữa máy dev / CI.

## Module `suicafe::interaction`

| Thành phần       | Mô tả |
|------------------|--------|
| `InteractionLog` | Shared object, field `count` tăng mỗi lần gọi. |
| `ping`           | Entry: emit `PingEvent { sender, merchant_tag, seq }`. |

Ứng dụng web hiện tại vẫn dùng RPC + digest thanh toán; module này là **nền on-chain** tùy chọn (ví dụ audit, workflow PTB từ ví khách).
