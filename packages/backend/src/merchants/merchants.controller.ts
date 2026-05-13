import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  Query,
  UseGuards,
  Req,
  ForbiddenException,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { MerchantsService } from './merchants.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import type { AuthenticatedRequest } from '../types/authenticated-request';

@Controller('merchants')
export class MerchantsController {
  constructor(private readonly merchantsService: MerchantsService) {}

  /** GET /api/merchants/:id/order-guard — public: whether customer must send GPS */
  @Get(':id/order-guard')
  async getOrderGuard(@Param('id') id: string) {
    return this.merchantsService.getOrderGuardConfig(id);
  }

  /** GET /api/merchants/:id/payment-info — VietQR / display (no secrets beyond public bank fields) */
  @Get(':id/payment-info')
  async getPaymentInfo(@Param('id') id: string) {
    return this.merchantsService.getPaymentInfo(id);
  }

  /** GET /api/merchants/:id/loyalty-hub — public: điểm, quà đổi, treasury Sui (UI) */
  @Get(':id/loyalty-hub')
  async loyaltyHub(@Param('id') id: string, @Query('phone') phone?: string) {
    return this.merchantsService.getLoyaltyHub(id, phone);
  }

  /** POST /api/merchants/:id/loyalty/redeem — public: đổi điểm lấy quà */
  @Post(':id/loyalty/redeem')
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  async loyaltyRedeem(
    @Param('id') id: string,
    @Body() body: { phone?: string; customerName?: string; rewardId?: number; staffPin?: string },
  ) {
    return this.merchantsService.redeemLoyaltyReward(id, {
      phone: String(body?.phone ?? ''),
      customerName: body?.customerName,
      rewardId: Number(body?.rewardId),
      staffPin: body?.staffPin as string | undefined,
    });
  }

  /** GET /api/merchants/:id/loyalty-rewards — danh sách quà (merchant JWT) */
  @Get(':id/loyalty-rewards')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('merchant')
  async listLoyaltyRewards(
    @Param('id') id: string,
    @Req() req: AuthenticatedRequest,
  ) {
    const shopId = req.user?.shopId;
    if (!shopId || shopId !== id)
      throw new ForbiddenException('Cannot view other shop');
    return { rewards: await this.merchantsService.listLoyaltyRewardsAdmin(id) };
  }

  /** POST /api/merchants/:id/loyalty-rewards — thêm quà */
  @Post(':id/loyalty-rewards')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('merchant')
  async createLoyaltyReward(
    @Param('id') id: string,
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      title?: string;
      description?: string | null;
      costPoints?: number;
      sortOrder?: number;
      active?: boolean;
    },
  ) {
    const shopId = req.user?.shopId;
    if (!shopId || shopId !== id)
      throw new ForbiddenException('Cannot update other shop');
    const row = await this.merchantsService.createLoyaltyReward(id, {
      title: String(body?.title ?? ''),
      description: body?.description,
      costPoints: Number(body?.costPoints),
      sortOrder: body?.sortOrder,
      active: body?.active,
    });
    return { reward: row };
  }

  /** PATCH /api/merchants/:id/loyalty-rewards/:rewardId */
  @Patch(':id/loyalty-rewards/:rewardId')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('merchant')
  async patchLoyaltyReward(
    @Param('id') id: string,
    @Param('rewardId') rewardId: string,
    @Req() req: AuthenticatedRequest,
    @Body()
    body: Partial<{
      title: string;
      description: string | null;
      costPoints: number;
      active: boolean;
      sortOrder: number;
    }>,
  ) {
    const shopId = req.user?.shopId;
    if (!shopId || shopId !== id)
      throw new ForbiddenException('Cannot update other shop');
    const row = await this.merchantsService.patchLoyaltyReward(id, rewardId, body);
    return { reward: row };
  }

  /** GET /api/merchants/:id/blocked-ips */
  @Get(':id/blocked-ips')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('merchant')
  async listBlockedIps(
    @Param('id') id: string,
    @Req() req: AuthenticatedRequest,
  ) {
    const shopId = req.user?.shopId;
    if (!shopId || shopId !== id)
      throw new ForbiddenException('Cannot view other shop');
    return { blockedIps: await this.merchantsService.listBlockedIps(id) };
  }

  /** POST /api/merchants/:id/blocked-ips { ip, note? } */
  @Post(':id/blocked-ips')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('merchant')
  async addBlockedIp(
    @Param('id') id: string,
    @Body() body: { ip?: string; note?: string },
    @Req() req: AuthenticatedRequest,
  ) {
    const shopId = req.user?.shopId;
    if (!shopId || shopId !== id)
      throw new ForbiddenException('Cannot update other shop');
    return this.merchantsService.addBlockedIp(
      id,
      String(body?.ip ?? '').trim(),
      body?.note ?? null,
    );
  }

  /** DELETE /api/merchants/:id/blocked-ips/:blockId */
  @Delete(':id/blocked-ips/:blockId')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('merchant')
  async removeBlockedIp(
    @Param('id') id: string,
    @Param('blockId') blockId: string,
    @Req() req: AuthenticatedRequest,
  ) {
    const shopId = req.user?.shopId;
    if (!shopId || shopId !== id)
      throw new ForbiddenException('Cannot update other shop');
    return this.merchantsService.removeBlockedIp(id, blockId);
  }

  /** PATCH /api/merchants/:id/settings — WiFi, timezone (merchant JWT) */
  @Patch(':id/settings')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('merchant')
  async patchSettings(
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
    @Req() req: AuthenticatedRequest,
  ) {
    const shopId = req.user?.shopId;
    if (!shopId || shopId !== id)
      throw new ForbiddenException('Cannot update other shop');
    return this.merchantsService.patchSettings(id, {
      wifi_ssid: body.wifi_ssid as string | undefined,
      wifi_password: body.wifi_password as string | undefined,
      timezone: body.timezone as string | undefined,
      opening_hours_json: body.opening_hours_json as string | null | undefined,
      feature_flags_json: body.feature_flags_json as string | null | undefined,
      sui_treasury_address: body.sui_treasury_address as string | null | undefined,
      sol_treasury_address: body.sol_treasury_address as string | null | undefined,
      loyalty_customer_policy_text: body.loyalty_customer_policy_text as string | null | undefined,
      redeem_staff_pin: body.redeem_staff_pin as string | null | undefined,
      referral_bonus_points:
        body.referral_bonus_points !== undefined
          ? Number(body.referral_bonus_points)
          : undefined,
    });
  }

  /** GET /api/merchants/:id/staff-invites */
  @Get(':id/staff-invites')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('merchant')
  async listStaffInvites(
    @Param('id') id: string,
    @Req() req: AuthenticatedRequest,
  ) {
    const shopId = req.user?.shopId;
    if (!shopId || shopId !== id)
      throw new ForbiddenException('Cannot view other shop');
    return { invites: await this.merchantsService.listStaffInvites(id) };
  }

  /** POST /api/merchants/:id/staff-invites { email, role } */
  @Post(':id/staff-invites')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('merchant')
  async createStaffInvite(
    @Param('id') id: string,
    @Body() body: { email: string; role?: string },
    @Req() req: AuthenticatedRequest,
  ) {
    const shopId = req.user?.shopId;
    if (!shopId || shopId !== id)
      throw new ForbiddenException('Cannot update other shop');
    const role = ['cashier', 'waiter', 'kitchen'].includes(String(body?.role))
      ? String(body.role)
      : 'waiter';
    const invite = await this.merchantsService.createStaffInvite(
      id,
      String(body?.email ?? '').trim(),
      role,
    );
    return { invite };
  }

  /** GET /api/merchants/:id/customers */
  @Get(':id/customers')
  async getCustomers(@Param('id') id: string) {
    return this.merchantsService.getCustomers(id);
  }

  /** PATCH /api/merchants/:id/loyalty-customer — chỉnh điểm / ví Sui liên kết (merchant) */
  @Patch(':id/loyalty-customer')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('merchant')
  async patchLoyaltyCustomer(
    @Param('id') id: string,
    @Body()
    body: { phone?: string; linkedSuiAddress?: string | null; points?: number },
    @Req() req: AuthenticatedRequest,
  ) {
    const shopId = req.user?.shopId;
    if (!shopId || shopId !== id)
      throw new ForbiddenException('Cannot update other shop');
    return this.merchantsService.updateLoyaltyCustomerStaff(id, {
      phone: String(body?.phone ?? ''),
      linkedSuiAddress: body?.linkedSuiAddress,
      points: body?.points,
    });
  }

  /** GET /api/merchants/:id */
  @Get(':id')
  async getMerchant(@Param('id') id: string) {
    return this.merchantsService.getMerchant(id);
  }

  /** PATCH /api/merchants/:id */
  @Patch(':id')
  async updateMerchant(
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.merchantsService.updateMerchant(id, body);
  }
}
