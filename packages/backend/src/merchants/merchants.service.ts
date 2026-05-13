import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { sql } from '../db/index';
import { getCanonicalMerchantId } from '../lib/shop-utils';
import { normalizeIp } from '../lib/request-ip';
import { parseLoyaltyDoubleFromFlags } from '../lib/loyalty-flags';
import {
  getSuiFixedPaymentMist,
  getSuiFixedPaymentSuiDisplay,
} from '../lib/sui-fixed-payment';
import { getSuiClusterFromEnv } from '../lib/sui-network';
import { SUI_DEFAULT_TREASURY_ADDRESS } from '../lib/sui-default-treasury';

const loyaltyHubCache = new Map<string, { exp: number; val: Record<string, unknown> }>();
const LOYALTY_HUB_TTL_MS = 25_000;

function clearMerchantLoyaltyHubCache(merchantId: string) {
  for (const k of [...loyaltyHubCache.keys()]) {
    if (k.startsWith(`${merchantId}::`)) loyaltyHubCache.delete(k);
  }
}

export interface MerchantRow {
  id: string;
  email: string;
  password: string;
  name: string;
  slogan: string | null;
  address: string | null;
  phone: string | null;
  logo_url: string | null;
  open_time: string | null;
  close_time: string | null;
  table_count: number | null;
  bank_name: string | null;
  bank_account: string | null;
  bank_owner: string | null;
  auto_accept: boolean;
  notify_sound: boolean;
  is_open: boolean;
  banner_url: string | null;
  qr_secret: string | null;
  role: string;
  created_at: Date;
  fcm_token: string | null;
  slug?: string;
  latitude?: number | null;
  longitude?: number | null;
  geo_fence_radius_m?: number | null;
  require_customer_location?: boolean;
}

@Injectable()
export class MerchantsService {
  async getOrderGuardConfig(merchantIdOrSlug: string) {
    const id = await getCanonicalMerchantId(merchantIdOrSlug);
    const [row] = (await sql`
      SELECT latitude, longitude, geo_fence_radius_m,
        COALESCE(require_customer_location, false) AS require_customer_location
      FROM merchants WHERE id = ${id}
    `) as unknown as {
      latitude: number | null;
      longitude: number | null;
      geo_fence_radius_m: number | null;
      require_customer_location: boolean;
    }[];
    if (!row) throw new NotFoundException('Merchant not found');
    if (!row.require_customer_location) {
      return { requireLocation: false as const };
    }
    return {
      requireLocation: true as const,
      centerLat: row.latitude,
      centerLng: row.longitude,
      radiusM: row.geo_fence_radius_m ?? 150,
    };
  }

  async listBlockedIps(merchantId: string) {
    const id = await getCanonicalMerchantId(merchantId);
    return (await sql`
      SELECT id::text AS id, ip, note, created_at::text AS created_at
      FROM merchant_blocked_ips
      WHERE merchant_id = ${id}
      ORDER BY created_at DESC
    `) as unknown as {
      id: string;
      ip: string;
      note: string | null;
      created_at: string;
    }[];
  }

  async addBlockedIp(merchantId: string, ip: string, note?: string | null) {
    const id = await getCanonicalMerchantId(merchantId);
    const nip = normalizeIp(ip);
    if (!nip) throw new BadRequestException('IP không hợp lệ');
    try {
      await sql`
        INSERT INTO merchant_blocked_ips (merchant_id, ip, note)
        VALUES (${id}, ${nip}, ${note ?? null})
      `;
    } catch (e: unknown) {
      const msg =
        e && typeof e === 'object' && 'message' in e
          ? String((e as Error).message)
          : '';
      if (msg.includes('unique') || msg.includes('duplicate')) {
        throw new BadRequestException('IP này đã có trong danh sách chặn');
      }
      throw e;
    }
    return { ok: true };
  }

  async removeBlockedIp(merchantId: string, blockId: string) {
    const id = await getCanonicalMerchantId(merchantId);
    const rows = (await sql`
      DELETE FROM merchant_blocked_ips
      WHERE id = ${blockId}::uuid AND merchant_id = ${id}
      RETURNING id
    `) as unknown as { id: string }[];
    if (!rows.length)
      throw new NotFoundException('Không tìm thấy bản ghi chặn IP');
    return { ok: true };
  }

  async getPaymentInfo(id: string) {
    const m = await this.getMerchant(id);
    return {
      bankName: m.bank_name ?? null,
      bankAccount: m.bank_account ?? null,
      bankOwner: m.bank_owner ?? null,
    };
  }

  async patchSettings(
    id: string,
    body: Partial<{
      wifi_ssid: string;
      wifi_password: string;
      timezone: string;
      opening_hours_json: string | null;
      feature_flags_json: string | null;
      sui_treasury_address: string | null;
      sol_treasury_address: string | null;
      loyalty_customer_policy_text: string | null;
      redeem_staff_pin: string | null;
      referral_bonus_points: number;
    }>,
  ): Promise<MerchantRow> {
    const existing =
      (await sql`SELECT * FROM merchants WHERE id = ${id}`) as unknown as MerchantRow[];
    if (!existing.length) throw new NotFoundException('Merchant not found');
    const e = existing[0];
    const ex = e as any;
    const wifiSsid =
      body.wifi_ssid !== undefined ? body.wifi_ssid : ex.wifi_ssid;
    const wifiPassword =
      body.wifi_password !== undefined ? body.wifi_password : ex.wifi_password;
    const timezone =
      body.timezone !== undefined
        ? body.timezone
        : (ex.timezone ?? 'Asia/Ho_Chi_Minh');
    const openingHours =
      body.opening_hours_json !== undefined
        ? body.opening_hours_json
        : (ex.opening_hours_json ?? null);
    const featureFlags =
      body.feature_flags_json !== undefined
        ? body.feature_flags_json
        : (ex.feature_flags_json ?? null);
    const suiTreasury =
      body.sui_treasury_address !== undefined
        ? body.sui_treasury_address
        : (ex.sui_treasury_address ?? null);
    const solTreasury =
      body.sol_treasury_address !== undefined
        ? body.sol_treasury_address
        : (ex.sol_treasury_address ?? null);
    const loyaltyPolicy =
      body.loyalty_customer_policy_text !== undefined
        ? body.loyalty_customer_policy_text
        : (ex.loyalty_customer_policy_text ?? null);
    const redeemPin =
      body.redeem_staff_pin !== undefined
        ? body.redeem_staff_pin
        : (ex.redeem_staff_pin ?? null);
    const refFromBody = Math.floor(Number(body.referral_bonus_points));
    const refFromEx = Math.floor(Number(ex.referral_bonus_points ?? 0));
    const referralBonus =
      body.referral_bonus_points !== undefined
        ? Number.isFinite(refFromBody) && refFromBody >= 0
          ? refFromBody
          : 0
        : Number.isFinite(refFromEx) && refFromEx >= 0
          ? refFromEx
          : 0;

    const bustHub =
      body.sui_treasury_address !== undefined ||
      body.sol_treasury_address !== undefined ||
      body.loyalty_customer_policy_text !== undefined ||
      body.redeem_staff_pin !== undefined ||
      body.referral_bonus_points !== undefined ||
      body.feature_flags_json !== undefined;

    const rows = (await sql`
      UPDATE merchants SET
        wifi_ssid = ${wifiSsid ?? null},
        wifi_password = ${wifiPassword ?? null},
        timezone = ${timezone},
        opening_hours_json = ${openingHours},
        feature_flags_json = ${featureFlags},
        sui_treasury_address = ${suiTreasury},
        sol_treasury_address = ${solTreasury},
        loyalty_customer_policy_text = ${loyaltyPolicy},
        redeem_staff_pin = ${redeemPin},
        referral_bonus_points = ${referralBonus}
      WHERE id = ${id}
      RETURNING *
    `) as unknown as MerchantRow[];
    if (bustHub) clearMerchantLoyaltyHubCache(id);
    return rows[0];
  }

  async listStaffInvites(merchantId: string) {
    return (await sql`
      SELECT id, email, role, token, expires_at::text AS expires_at, created_at::text AS created_at
      FROM staff_invites
      WHERE merchant_id = ${merchantId}
      ORDER BY created_at DESC
    `) as unknown as unknown[];
  }

  async createStaffInvite(merchantId: string, email: string, role: string) {
    const token =
      crypto.randomUUID().replace(/-/g, '') +
      crypto.randomUUID().replace(/-/g, '');
    const expires = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const [row] = (await sql`
      INSERT INTO staff_invites (merchant_id, email, token, role, expires_at)
      VALUES (${merchantId}, ${email}, ${token}, ${role}, ${expires.toISOString()})
      RETURNING id, email, role, token, expires_at::text AS expires_at, created_at::text AS created_at
    `) as unknown as unknown[];
    return row;
  }

  async getMerchant(id: string): Promise<MerchantRow> {
    try {
      // Find merchant by their own ID OR slug
      const rows = (await sql`
        SELECT *
        FROM merchants
        WHERE id::text = ${id}::text OR slug = ${id}
      `) as unknown as MerchantRow[];
      if (!rows || rows.length === 0) {
        throw new NotFoundException('Merchant not found');
      }
      return rows[0];
    } catch (error) {
      if (error instanceof NotFoundException) throw error;
      console.error('DB Error in getMerchant:', error);
      throw new NotFoundException('Merchant not found or DB error');
    }
  }

  async updateMerchant(
    id: string,
    data: Partial<{
      name: string;
      slogan: string;
      address: string;
      phone: string;
      logo_url: string;
      open_time: string;
      close_time: string;
      table_count: number;
      bank_name: string;
      bank_account: string;
      bank_owner: string;
      auto_accept: boolean;
      notify_sound: boolean;
      is_open: boolean;
      banner_url: string;
      qr_secret: string;
      slug: string;
      latitude: number | null;
      longitude: number | null;
      geo_fence_radius_m: number | null;
      require_customer_location: boolean;
    }>,
  ): Promise<MerchantRow> {
    try {
      const existing =
        (await sql`SELECT * FROM merchants WHERE id = ${id}`) as unknown as MerchantRow[];
      if (!existing.length) throw new NotFoundException('Merchant not found');
      const e = existing[0];
      const ex = e as any;

      const rows = (await sql`
        UPDATE merchants SET
          name        = ${data.name ?? e.name ?? null},
          slogan      = ${data.slogan ?? e.slogan ?? null},
          address     = ${data.address ?? e.address ?? null},
          phone       = ${data.phone ?? e.phone ?? null},
          logo_url    = ${data.logo_url ?? e.logo_url ?? null},
          open_time   = ${data.open_time ?? e.open_time ?? null},
          close_time  = ${data.close_time ?? e.close_time ?? null},
          table_count = ${data.table_count ?? e.table_count ?? null},
          bank_name   = ${data.bank_name ?? e.bank_name ?? null},
          bank_account= ${data.bank_account ?? e.bank_account ?? null},
          bank_owner  = ${data.bank_owner ?? e.bank_owner ?? null},
          auto_accept = ${data.auto_accept ?? e.auto_accept ?? null},
          notify_sound= ${data.notify_sound ?? e.notify_sound ?? null},
          is_open     = ${data.is_open ?? e.is_open ?? null},
          banner_url  = ${data.banner_url ?? e.banner_url ?? null},
          qr_secret   = ${data.qr_secret ?? e.qr_secret ?? null},
          slug        = ${data.slug ?? e.slug ?? null},
          latitude    = ${data.latitude !== undefined ? data.latitude : (ex.latitude ?? null)},
          longitude   = ${data.longitude !== undefined ? data.longitude : (ex.longitude ?? null)},
          geo_fence_radius_m = ${data.geo_fence_radius_m !== undefined ? data.geo_fence_radius_m : (ex.geo_fence_radius_m ?? null)},
          require_customer_location = ${data.require_customer_location !== undefined ? data.require_customer_location : (ex.require_customer_location ?? false)}
        WHERE id = ${id}
        RETURNING *
      `) as unknown as MerchantRow[];
      return rows[0];
    } catch (error) {
      if (error instanceof NotFoundException) throw error;
      console.error('DB Error in updateMerchant:', error);
      throw new NotFoundException('Merchant not found or DB error');
    }
  }

  async getCustomers(merchantId: string) {
    try {
      const canonicalId = await getCanonicalMerchantId(merchantId);
      const customers = await sql`
        WITH agg AS (
          SELECT
            COALESCE(customer_phone, customer_name, 'Anonymous') AS id,
            COALESCE(MAX(customer_name), 'Khách vãng lai') AS name,
            MAX(customer_phone) AS phone,
            MAX(created_at) AS "lastOrderAt",
            MAX(created_at) AS "createdAt",
            COUNT(*)::int AS "totalOrders",
            SUM(total_price::numeric)::float AS "totalSpent"
          FROM orders
          WHERE merchant_id = ${canonicalId}
            AND (customer_phone IS NOT NULL OR customer_name IS NOT NULL)
          GROUP BY COALESCE(customer_phone, customer_name, 'Anonymous')
        )
        SELECT
          agg.id,
          agg.name,
          agg.phone,
          agg."lastOrderAt",
          agg."createdAt",
          agg."totalOrders",
          agg."totalSpent",
          COALESCE(la.points, 0)::int AS "loyaltyPoints",
          la.linked_sui_address AS "linkedSuiAddress"
        FROM agg
        LEFT JOIN loyalty_accounts la
          ON la.merchant_id = ${canonicalId}
          AND agg.phone IS NOT NULL
          AND la.customer_phone = agg.phone
        ORDER BY agg."lastOrderAt" DESC
      `;
      return {
        customers,
        loyaltyUiSuiPerPoint: this.loyaltyUiSuiPerPoint(),
      };
    } catch (error) {
      console.error('DB Error in getCustomers:', error);
      return { customers: [], loyaltyUiSuiPerPoint: this.loyaltyUiSuiPerPoint() };
    }
  }

  /** Merchant chỉnh điểm / ví Sui liên kết cho khách (theo SĐT). */
  async updateLoyaltyCustomerStaff(
    merchantIdOrSlug: string,
    body: { phone: string; linkedSuiAddress?: string | null; points?: number },
  ) {
    const merchantId = await getCanonicalMerchantId(merchantIdOrSlug);
    const phone = String(body.phone ?? '')
      .replace(/\s+/g, '')
      .trim();
    if (phone.length < 8) {
      throw new BadRequestException('Số điện thoại không hợp lệ');
    }

    const hasLink = body.linkedSuiAddress !== undefined;
    const hasPoints = body.points !== undefined;
    if (!hasLink && !hasPoints) {
      throw new BadRequestException('Cần linkedSuiAddress hoặc points');
    }

    if (hasLink) {
      const raw = body.linkedSuiAddress;
      if (raw !== null && raw !== undefined && String(raw).trim() !== '') {
        const s = String(raw).trim();
        if (s.length < 10 || !s.startsWith('0x')) {
          throw new BadRequestException('Địa chỉ ví Sui không hợp lệ');
        }
      }
    }

    if (hasPoints) {
      const p = Math.floor(Number(body.points));
      if (!Number.isFinite(p) || p < 0 || p > 99_999_999) {
        throw new BadRequestException('Điểm không hợp lệ');
      }
    }

    const [cur] = (await sql`
      SELECT points, linked_sui_address
      FROM loyalty_accounts
      WHERE merchant_id = ${merchantId} AND customer_phone = ${phone}
      LIMIT 1
    `) as unknown as {
      points: number;
      linked_sui_address: string | null;
    }[];

    const oldPoints = cur ? Number(cur.points) : 0;
    const oldLink = cur?.linked_sui_address ?? null;

    const nextPoints = hasPoints ? Math.floor(Number(body.points)) : oldPoints;
    let linkVal: string | null;
    if (hasLink) {
      const raw = body.linkedSuiAddress;
      linkVal =
        raw === null || raw === undefined || String(raw).trim() === ''
          ? null
          : String(raw).trim();
    } else {
      linkVal = oldLink;
    }

    const delta = nextPoints - oldPoints;

    await sql`
      INSERT INTO loyalty_accounts (merchant_id, customer_phone, customer_name, points, linked_sui_address)
      VALUES (${merchantId}, ${phone}, null, ${nextPoints}, ${linkVal})
      ON CONFLICT (merchant_id, customer_phone)
      DO UPDATE SET
        points = EXCLUDED.points,
        linked_sui_address = EXCLUDED.linked_sui_address,
        updated_at = NOW()
    `;

    if (delta !== 0) {
      await sql`
        INSERT INTO loyalty_transactions (merchant_id, order_id, customer_phone, delta_points, reason)
        VALUES (${merchantId}, NULL, ${phone}, ${delta}, ${'merchant_adjust'})
      `;
    }

    clearMerchantLoyaltyHubCache(merchantId);
    return { ok: true as const, points: nextPoints, linkedSuiAddress: linkVal };
  }

  private resolveSuiTreasury(
    row?: { sui_treasury_address?: string | null } | null,
  ): string {
    const fromRow = row?.sui_treasury_address?.trim();
    if (fromRow) return fromRow;
    return process.env.SUI_TREASURY_ADDRESS?.trim() || SUI_DEFAULT_TREASURY_ADDRESS;
  }

  /** Hệ số chỉ để hiển thị “tương đương SUI” trên UI — không phải tỷ giá thực. */
  private loyaltyUiSuiPerPoint(): number {
    const v = parseFloat(process.env.LOYALTY_UI_SUI_PER_POINT || '0.0001');
    return Number.isFinite(v) && v > 0 ? v : 0.0001;
  }

  async ensureDefaultLoyaltyRewards(merchantId: string): Promise<void> {
    const id = await getCanonicalMerchantId(merchantId);
    const [{ c }] = (await sql`
      SELECT COUNT(*)::int AS c FROM loyalty_rewards WHERE merchant_id = ${id}
    `) as unknown as { c: number }[];
    if (c > 0) return;
    await sql`
      INSERT INTO loyalty_rewards (merchant_id, title, description, cost_points, sort_order, active)
      VALUES
        (${id}, 'Nước suối', 'Đổi 1 chai nước suối tại quầy', 50, 1, true),
        (${id}, 'Giảm 10%', 'Voucher giảm 10% cho đơn tiếp theo (theo quy định quán)', 200, 2, true),
        (${id}, 'Món tráng miệng', 'Chọn món tráng miệng trong ngày', 350, 3, true)
    `;
  }

  async getLoyaltyHub(merchantIdOrSlug: string, phoneRaw?: string) {
    const merchantId = await getCanonicalMerchantId(merchantIdOrSlug);
    const phone = phoneRaw?.replace(/\s+/g, '').trim() || '';
    const cacheKey = `${merchantId}::${phone}`;
    const now = Date.now();
    const hit = loyaltyHubCache.get(cacheKey);
    if (hit && hit.exp > now) {
      return hit.val;
    }

    await this.ensureDefaultLoyaltyRewards(merchantId);
    const rewards = (await sql`
      SELECT id, title, description, cost_points AS "costPoints", sort_order AS "sortOrder"
      FROM loyalty_rewards
      WHERE merchant_id = ${merchantId} AND active = true
      ORDER BY sort_order ASC, id ASC
    `) as unknown as {
      id: number;
      title: string;
      description: string | null;
      costPoints: number;
      sortOrder: number;
    }[];

    const [mextra] = (await sql`
      SELECT sui_treasury_address, sol_treasury_address, loyalty_customer_policy_text,
        redeem_staff_pin, COALESCE(referral_bonus_points, 0)::int AS referral_bonus_points,
        feature_flags_json
      FROM merchants WHERE id = ${merchantId} LIMIT 1
    `) as unknown as {
      sui_treasury_address: string | null;
      sol_treasury_address: string | null;
      loyalty_customer_policy_text: string | null;
      redeem_staff_pin: string | null;
      referral_bonus_points: number;
      feature_flags_json: string | null;
    }[];

    let points = 0;
    let customerName: string | null = null;
    let linkedSuiAddress: string | null = null;
    if (phone.length >= 8) {
      const [acc] = (await sql`
        SELECT points, customer_name, linked_sui_address
        FROM loyalty_accounts
        WHERE merchant_id = ${merchantId} AND customer_phone = ${phone}
        LIMIT 1
      `) as unknown as {
        points: number;
        customer_name: string | null;
        linked_sui_address: string | null;
      }[];
      if (acc) {
        points = Number(acc.points || 0);
        customerName = acc.customer_name;
        linkedSuiAddress = acc.linked_sui_address ?? null;
      }
    }
    const uiSuiPerPoint = this.loyaltyUiSuiPerPoint();
    const dbl = parseLoyaltyDoubleFromFlags(mextra?.feature_flags_json ?? null);
    const pinThreshold = Math.max(
      1,
      parseInt(process.env.REDEEM_STAFF_PIN_THRESHOLD || '300', 10) || 300,
    );
    const pinConfigured = Boolean(mextra?.redeem_staff_pin?.trim());

    const fixedMist = getSuiFixedPaymentMist();
    const suiNetwork = getSuiClusterFromEnv();
    const out = {
      merchantId,
      suiNetwork,
      suiPaymentFixedSui: getSuiFixedPaymentSuiDisplay(),
      suiPaymentFixedMist: fixedMist.toString(),
      suiTreasuryAddress: this.resolveSuiTreasury(mextra ?? null),
      solTreasuryAddress: mextra?.sol_treasury_address?.trim() || null,
      loyaltyCustomerPolicyText: mextra?.loyalty_customer_policy_text ?? null,
      earnRuleVndPerPoint: 1000,
      loyaltyUiSuiPerPoint: uiSuiPerPoint,
      equivalentSuiUi: Math.round(points * uiSuiPerPoint * 1_000_000) / 1_000_000,
      loyaltyDoublePointsActive: dbl.active,
      loyaltyDoubleMultiplier: dbl.mult,
      referralBonusPoints: Number(mextra?.referral_bonus_points ?? 0),
      redeemStaffPinEnabled: pinConfigured,
      redeemStaffPinThreshold: pinThreshold,
      account:
        phone.length >= 8
          ? {
              phone,
              points,
              customerName,
              linkedSuiAddress,
              equivalentSuiUi:
                Math.round(points * uiSuiPerPoint * 1_000_000) / 1_000_000,
            }
          : null,
      rewards,
    };
    loyaltyHubCache.set(cacheKey, { exp: now + LOYALTY_HUB_TTL_MS, val: out });
    return out;
  }

  async redeemLoyaltyReward(
    merchantIdOrSlug: string,
    body: {
      phone: string;
      customerName?: string | null;
      rewardId: number;
      staffPin?: string | null;
    },
  ) {
    const merchantId = await getCanonicalMerchantId(merchantIdOrSlug);
    const phone = String(body.phone ?? '')
      .replace(/\s+/g, '')
      .trim();
    if (phone.length < 8) {
      throw new BadRequestException('Số điện thoại không hợp lệ');
    }
    const rewardId = Number(body.rewardId);
    if (!Number.isFinite(rewardId) || rewardId < 1) {
      throw new BadRequestException('Quà không hợp lệ');
    }
    const [reward] = (await sql`
      SELECT id, title, cost_points AS cost_points
      FROM loyalty_rewards
      WHERE id = ${rewardId} AND merchant_id = ${merchantId} AND active = true
      LIMIT 1
    `) as unknown as { id: number; title: string; cost_points: number }[];
    if (!reward) throw new NotFoundException('Không tìm thấy quà');
    const cost = Number(reward.cost_points);
    const name = body.customerName?.trim() || null;

    const [merchantCfg] = (await sql`
      SELECT redeem_staff_pin FROM merchants WHERE id = ${merchantId} LIMIT 1
    `) as unknown as { redeem_staff_pin: string | null }[];
    const pinSaved = merchantCfg?.redeem_staff_pin?.trim() || '';
    const pinThreshold = Math.max(
      1,
      parseInt(process.env.REDEEM_STAFF_PIN_THRESHOLD || '300', 10) || 300,
    );
    if (pinSaved && cost >= pinThreshold) {
      const got = String(body.staffPin ?? '').trim();
      if (got !== pinSaved) {
        throw new BadRequestException('Cần PIN nhân viên đúng để đổi quà này.');
      }
    }

    await sql`
      INSERT INTO loyalty_accounts (merchant_id, customer_phone, customer_name, points)
      VALUES (${merchantId}, ${phone}, ${name}, 0)
      ON CONFLICT (merchant_id, customer_phone)
      DO UPDATE SET
        customer_name = COALESCE(EXCLUDED.customer_name, loyalty_accounts.customer_name),
        updated_at = NOW()
    `;

    const [upd] = (await sql`
      UPDATE loyalty_accounts
      SET points = points - ${cost}, updated_at = NOW()
      WHERE merchant_id = ${merchantId}
        AND customer_phone = ${phone}
        AND points >= ${cost}
      RETURNING points
    `) as unknown as { points: number }[];
    if (!upd) {
      throw new BadRequestException('Không đủ điểm để đổi quà');
    }

    await sql`
      INSERT INTO loyalty_transactions (merchant_id, order_id, customer_phone, delta_points, reason)
      VALUES (${merchantId}, NULL, ${phone}, ${-cost}, ${`redeem:${reward.id}:${reward.title}`})
    `;

    clearMerchantLoyaltyHubCache(merchantId);

    return {
      ok: true,
      remainingPoints: Number(upd.points),
      redeemed: { id: reward.id, title: reward.title, costPoints: cost },
    };
  }

  async listLoyaltyRewardsAdmin(merchantId: string) {
    const id = await getCanonicalMerchantId(merchantId);
    return (await sql`
      SELECT id, title, description, cost_points AS "costPoints", active, sort_order AS "sortOrder", created_at::text AS "createdAt"
      FROM loyalty_rewards
      WHERE merchant_id = ${id}
      ORDER BY sort_order ASC, id ASC
    `) as unknown as unknown[];
  }

  async createLoyaltyReward(
    merchantId: string,
    row: {
      title: string;
      description?: string | null;
      costPoints: number;
      sortOrder?: number;
      active?: boolean;
    },
  ) {
    const id = await getCanonicalMerchantId(merchantId);
    const title = String(row.title ?? '').trim();
    if (!title) throw new BadRequestException('Thiếu tên quà');
    const cost = Math.floor(Number(row.costPoints));
    if (!Number.isFinite(cost) || cost < 1) {
      throw new BadRequestException('costPoints phải ≥ 1');
    }
    const sortOrder =
      row.sortOrder != null && Number.isFinite(Number(row.sortOrder))
        ? Math.floor(Number(row.sortOrder))
        : 0;
    const active = row.active !== false;
    const [ins] = (await sql`
      INSERT INTO loyalty_rewards (merchant_id, title, description, cost_points, sort_order, active)
      VALUES (${id}, ${title}, ${row.description ?? null}, ${cost}, ${sortOrder}, ${active})
      RETURNING id, title, description, cost_points AS "costPoints", active, sort_order AS "sortOrder"
    `) as unknown as unknown[];
    return ins;
  }

  async patchLoyaltyReward(
    merchantId: string,
    rewardId: string,
    patch: Partial<{ title: string; description: string | null; costPoints: number; active: boolean; sortOrder: number }>,
  ) {
    const id = await getCanonicalMerchantId(merchantId);
    const rid = parseInt(rewardId, 10);
    if (!Number.isFinite(rid)) throw new BadRequestException('rewardId không hợp lệ');
    const [existing] = (await sql`
      SELECT * FROM loyalty_rewards WHERE id = ${rid} AND merchant_id = ${id} LIMIT 1
    `) as unknown as any[];
    if (!existing) throw new NotFoundException('Không tìm thấy quà');
    const title =
      patch.title !== undefined ? String(patch.title).trim() : existing.title;
    const description =
      patch.description !== undefined ? patch.description : existing.description;
    const costPoints =
      patch.costPoints !== undefined
        ? Math.floor(Number(patch.costPoints))
        : Number(existing.cost_points);
    if (!Number.isFinite(costPoints) || costPoints < 1) {
      throw new BadRequestException('costPoints phải ≥ 1');
    }
    const active =
      patch.active !== undefined ? !!patch.active : !!existing.active;
    const sortOrder =
      patch.sortOrder !== undefined
        ? Math.floor(Number(patch.sortOrder))
        : Number(existing.sort_order);
    const [row] = (await sql`
      UPDATE loyalty_rewards SET
        title = ${title},
        description = ${description},
        cost_points = ${costPoints},
        active = ${active},
        sort_order = ${sortOrder}
      WHERE id = ${rid} AND merchant_id = ${id}
      RETURNING id, title, description, cost_points AS "costPoints", active, sort_order AS "sortOrder"
    `) as unknown as unknown[];
    return row;
  }
}
