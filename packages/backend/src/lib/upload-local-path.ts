import { existsSync, mkdirSync } from 'fs';
import { join, resolve } from 'path';

/** R2/S3: đủ để gọi PutObject (không yêu cầu R2_PUBLIC_URL — URL trả về xử lý riêng). */
export function isR2UploadConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return !!(
    env.R2_BUCKET_NAME?.trim() &&
    env.R2_ENDPOINT?.trim() &&
    env.R2_ACCESS_KEY_ID?.trim() &&
    env.R2_SECRET_ACCESS_KEY?.trim()
  );
}

/**
 * Thư mục lưu file trên đĩa:
 * - Có `UPLOAD_LOCAL_DIR` → luôn dùng (ghi đè R2).
 * - Không có nhưng R2 chưa đủ cấu hình → mặc định `./uploads-local` trong cwd backend.
 * - R2 đủ cấu hình và không set `UPLOAD_LOCAL_DIR` → null (chỉ upload lên object storage).
 */
export function getLocalUploadRoot(env: NodeJS.ProcessEnv = process.env): string | null {
  const explicit = env.UPLOAD_LOCAL_DIR?.trim();
  if (explicit) {
    return explicit.startsWith('.')
      ? resolve(join(process.cwd(), explicit))
      : resolve(explicit);
  }
  if (isR2UploadConfigured(env)) return null;
  return resolve(join(process.cwd(), 'uploads-local'));
}

export function ensureUploadDirectory(dir: string): void {
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
}
