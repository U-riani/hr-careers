import { createHash } from "node:crypto";
import { AppError, one } from "@/lib/gtex-db";

export function rateLimit(key: string, limit: number) {
  const digest = createHash("sha256").update(key).digest("hex");
  const hour = Math.floor(Date.now() / 3_600_000);
  const result = one<{ count: number }>(
    `INSERT INTO rate_limits(key,window_start,count) VALUES (?,?,1)
     ON CONFLICT(key) DO UPDATE SET
       count=CASE WHEN window_start=excluded.window_start THEN count+1 ELSE 1 END,
       window_start=excluded.window_start
     RETURNING count`,
    digest, hour,
  );
  if (result && result.count > limit) {
    throw new AppError(429, "ძალიან ბევრი მცდელობაა. გთხოვთ, მოგვიანებით სცადოთ.");
  }
}
