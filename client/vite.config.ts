import { defineConfig } from "vite";

export default defineConfig({
  resolve: {
    preserveSymlinks: true,
  },
  // Ortak paket kaynak olarak okunur; önbelleğe alınırsa yeni export'lar (örn. SKILLS) görünmez.
  optimizeDeps: {
    exclude: ["@trwebko/shared"],
  },
  server: {
    port: 5173,
    host: true,
  },
});
