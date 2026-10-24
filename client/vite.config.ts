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
    // preserveSymlinks ile ortak paket node_modules yolunda görünür; Vite node_modules'u izlemez ve
    // shared'deki yeni export'lar (örn. WORLD) eski önbellekten sunulurdu. Bu paketi izlemeye al.
    watch: {
      ignored: ["!**/node_modules/@trwebko/**"],
    },
  },
});
