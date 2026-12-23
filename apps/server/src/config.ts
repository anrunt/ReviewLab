import { getDataDir } from "@review-lab/reviewer/auth";
import { z } from "zod";

export function readConfig(useVite: boolean) {
  const config = z.object({
    HOST: z.union([z.hostname(), z.ipv4(), z.ipv6()]).default("127.0.0.1"),
    PORT: z.string().regex(/^\d+$/).transform(Number).pipe(z.int().min(1).max(65535)).default(3000),
    DATA_DIR: z.string().optional().transform((_, ctx) => {
      try {
        return getDataDir();
      } catch {
        ctx.addIssue({ code: "custom", message: "Invalid DATA_DIR." });

        return z.NEVER;
      }
    }),
    PUBLIC_URL: z.url().transform(value => new URL(value)).refine(isPublicOrigin).optional(),
  }).safeParse(process.env);

  if (!config.success) {
    const fields = config.error.issues.map(issue => issue.path.join("."));
    throw new Error(`Invalid server configuration. Check ${fields.join(", ")}.`);
  }

  const { PORT, PUBLIC_URL } = config.data;
  const publicUrl = useVite ? new URL("http://localhost:5173") : PUBLIC_URL ?? new URL(`http://localhost:${PORT}`);

  return { ...config.data, PUBLIC_URL: publicUrl };
}

function isPublicOrigin(url: URL) {
  if (url.username || url.password || url.href !== `${url.origin}/` || url.port === "0") {
    return false;
  }

  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);

  return url.protocol === "https:" || (local && url.protocol === "http:");
}
