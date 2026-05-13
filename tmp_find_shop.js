
import { sql } from './packages/backend/src/db/index.js';

async function test() {
  try {
    const shops = await sql`SELECT id, name FROM "Shop" LIMIT 1`;
    console.log('SHOP_INFO:', JSON.stringify(shops[0]));
    process.exit(0);
  } catch (e) {
    console.error(e);
    process.exit(1);
  }
}
test();
