# Sui Cafe

Bản clone (white-label) từ codebase menu QR / đặt món đa tenant — backend NestJS + Drizzle, frontend React + Vite.

## Sui Move (Testnet)

- Package: [`packages/move/suicafe`](packages/move/suicafe) — module `suicafe::interaction` (shared log + events).
- Hướng dẫn build / publish: [`packages/move/README.md`](packages/move/README.md).

Web app vẫn dùng RPC + xác minh digest; Move là lớp on-chain mở rộng (audit, PTB).

## Yêu cầu

- Node.js ≥ 20

## Cài đặt

```bash
cd sui-cafe
npm install
```

## Cấu hình

1. **Backend**: copy `packages/backend/.env.example` → `packages/backend/.env` và điền `DATABASE_URL`, JWT, Firebase (nếu dùng push).
2. **Frontend**: tạo `packages/frontend/.env` theo `FIREBASE-SETUP.md` nếu cần FCM.

> File `.env` production **không** được đưa vào repo; clone này đã **xoá** `.env` backend nếu bị sao chép nhầm — hãy tạo lại từ `.env.example`.

## Chạy dev

```bash
npm run dev:backend    # API (mặc định cổng trong .env)
npm run dev:frontend   # Vite
```

Hoặc `npm run dev` (chạy song song — tuỳ shell).

## Package workspace

- `@suicafe/backend` — API NestJS  
- `@suicafe/shared` — tiện ích dùng chung  
- `packages/frontend` — SPA khách / merchant  

## PM2 (production)

`ecosystem.config.js` dùng tên process `sui-cafe-backend` / `sui-cafe-frontend`.
