/**
 * One-off / dev: platform admin row in `merchants` (auth uses email + bcrypt password).
 * Run: npm run db:seed:admin -w packages/backend
 */
import { existsSync } from 'node:fs';
import postgres from 'postgres';
import { config } from 'dotenv';
import { resolve } from 'node:path';
import * as bcrypt from 'bcryptjs';
import { randomUUID } from 'crypto';

const envCandidates = [
  resolve(process.cwd(), '.env'),
  resolve(process.cwd(), 'packages/backend/.env'),
  resolve(__dirname, '../../../.env'),
];
for (const p of envCandidates) {
  if (existsSync(p)) config({ path: p, override: true });
}

const DATABASE_URL = process.env.DATABASE_URL?.trim();
if (!DATABASE_URL) {
  console.error(
    'DATABASE_URL chưa có. Tạo packages/backend/.env (copy .env.example) và điền chuỗi Postgres.\n' +
      'Đã tìm .env tại: ' +
      (envCandidates.filter(existsSync).join(', ') || '(không có file)'),
  );
  process.exit(1);
}

const sql = postgres(DATABASE_URL);

async function main() {
  const email = 'admin';
  const plainPassword = 'admin';
  const hash = await bcrypt.hash(plainPassword, 10);

  const [existing] = await sql`SELECT id FROM merchants WHERE email = ${email}`;

  if (existing) {
    await sql`
      UPDATE merchants
      SET password = ${hash},
          role = 'super_admin',
          account_status = 'approved',
          name = COALESCE(NULLIF(trim(name), ''), 'System Admin')
      WHERE email = ${email}
    `;
    console.log('Updated existing admin row (email: admin).');
  } else {
    const id = randomUUID();
    await sql`
      INSERT INTO merchants (
        id, email, password, name, slug, role, account_status
      ) VALUES (
        ${id},
        ${email},
        ${hash},
        'System Admin',
        ${'admin-' + id.slice(0, 8)},
        'super_admin',
        'approved'
      )
    `;
    console.log('Inserted admin row (email: admin, password: admin).');
  }

  await sql.end();
}

main().catch((e: unknown) => {
  console.error(e);
  const msg = e && typeof e === 'object' && 'message' in e ? String((e as Error).message) : '';
  if (msg.includes('relation "merchants" does not exist')) {
    console.error(
      '\n→ Bảng merchants chưa có. Chạy trước: npm run db:push -w packages/backend\n',
    );
  }
  if (msg.includes('column') && msg.includes('does not exist')) {
    console.error(
      '\n→ Schema DB lệch so với code. Thử: npm run db:push -w packages/backend\n',
    );
  }
  process.exit(1);
});
