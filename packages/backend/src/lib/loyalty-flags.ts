/**
 * Đọc cờ nhân đôi điểm từ `merchants.feature_flags_json` (JSON tự do).
 * Ví dụ: { "loyaltyDoublePointsUntil": "2026-12-31T23:59:59.000Z", "loyaltyDoubleMultiplier": 2 }
 * Hoặc lồng: { "loyalty": { "doublePointsUntil": "...", "multiplier": 2 } }
 */
export function parseLoyaltyDoubleFromFlags(
  featureFlagsJson: string | null | undefined,
): { active: boolean; mult: number } {
  if (!featureFlagsJson || !String(featureFlagsJson).trim()) {
    return { active: false, mult: 1 };
  }
  try {
    const j = JSON.parse(String(featureFlagsJson)) as Record<string, unknown>;
    const nested = (j.loyalty as Record<string, unknown> | undefined) || {};
    const until =
      (j.loyaltyDoublePointsUntil as string | undefined) ||
      (nested.doublePointsUntil as string | undefined);
    let mult = Number(j.loyaltyDoubleMultiplier ?? nested.multiplier ?? 2);
    if (!Number.isFinite(mult) || mult < 2) mult = 2;
    mult = Math.floor(mult);
    if (until) {
      const t = new Date(String(until)).getTime();
      if (!Number.isNaN(t) && t > Date.now()) return { active: true, mult };
    }
  } catch {
    /* ignore invalid JSON */
  }
  return { active: false, mult: 1 };
}
