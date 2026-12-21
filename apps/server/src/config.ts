import { getDataDir } from "@review-lab/reviewer/auth";
import { z } from "zod";

export function readConfig() {
  const config = z.object({
    HOST: z.union([z.hostname(), z.ipv4(), z.ipv6()]).default("127.0.0.1"),
    PORT: z.string().regex(/^\d+$/).transform(Number).pipe(z.int().min(1).max(65535)).default(3000),
    DATA_DIR: z.string().trim().min(1).default(getDataDir),
  }).safeParse(process.env);

  if (!config.success) {
    const fields = config.error.issues.map(issue => issue.path.join("."));
    throw new Error(`Invalid server configuration. Check ${fields.join(", ")}.`);
  }

  return config.data;
}
