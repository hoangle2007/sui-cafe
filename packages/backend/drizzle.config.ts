import { existsSync } from 'node:fs';
import { config as loadEnv } from 'dotenv';
import { resolve } from 'node:path';
import type { Config } from 'drizzle-kit';

/** Thứ tự: gốc monorepo → package backend (ghi đè). Hỗ trợ chạy `npm run db:push` từ thư mục gốc hoặc từ packages/backend. */
const envPaths = [
  resolve(process.cwd(), '.env'),
  resolve(process.cwd(), 'packages/backend/.env'),
  resolve(__dirname, '.env'),
  resolve(__dirname, '..', '.env'),
];
for (const p of envPaths) {
  if (existsSync(p)) loadEnv({ path: p, override: true });
}

const databaseUrl = process.env.DATABASE_URL?.trim();
if (!databaseUrl) {
  throw new Error(
    'DATABASE_URL chưa có. Tạo file packages/backend/.env (copy từ .env.example) và đặt:\n' +
      '  DATABASE_URL=postgresql://USER:PASSWORD@127.0.0.1:5432/DBNAME\n' +
      'Đã thử nạp .env tại: ' + envPaths.filter(existsSync).join(', ') +
      (envPaths.every((p) => !existsSync(p)) ? ' (không tìm thấy file nào)' : ''),
  );
}

export default {
  schema: './src/db/schema.ts',
  out: './src/db/migrations',
  dialect: 'postgresql',
  dbCredentials: {
    url: databaseUrl,
  },
} satisfies Config;