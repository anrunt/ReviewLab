import { isIPv6 } from "node:net";
import { resolve } from "node:path";
import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, resolve(import.meta.dirname, "../.."), ["HOST", "PORT"]);
  const host = env.HOST ?? "127.0.0.1";
  const port = env.PORT ?? "3000";
  const target = `http://${isIPv6(host) ? `[${host}]` : host}:${port}`;

  return {
    plugins: [tanstackRouter(), react(), tailwindcss()],
    server: {
      port: 5173,
      strictPort: true,
      proxy: { "/api": target },
    },
  };
});
