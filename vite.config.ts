import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

// base "./" (relativo) funciona em qualquer nome de repositório do GitHub
// Pages, sem precisar editar isso toda vez que o repo mudar de nome.
export default defineConfig({
  plugins: [
    react(),
    // guarda o site no aparelho para abrir sem internet (e permite "Instalar app")
    VitePWA({
      registerType: "autoUpdate",
      injectRegister: "auto",
      workbox: { globPatterns: ["**/*.{js,css,html,png,ico,svg,woff2}"], maximumFileSizeToCacheInBytes: 5_000_000 },
      manifest: {
        name: "RIKVEN Sistemas", short_name: "RIKVEN", lang: "pt-BR", start_url: "./", display: "standalone",
        background_color: "#F3F5F9", theme_color: "#F3F5F9",
        icons: [{ src: "icon-192.png", sizes: "192x192", type: "image/png" }, { src: "icon-512.png", sizes: "512x512", type: "image/png" }],
      },
    }),
  ],
  base: "./",
  build: {
    rollupOptions: {
      output: {
        // Bibliotecas grandes ficam em arquivos próprios: mudam raramente, então o
        // navegador as mantém em cache entre um deploy e outro.
        manualChunks(id) {
          if (!id.includes("node_modules")) return undefined;
          if (id.includes("firebase") || id.includes("@firebase")) return "vendor-firebase";
          if (id.includes("recharts") || id.includes("d3-") || id.includes("victory-vendor")) return "vendor-charts";
          if (id.includes("react-router") || id.includes("@remix-run")) return "vendor-router";
          if (/node_modules\/(react|react-dom|scheduler)\//.test(id)) return "vendor-react";
          return undefined;
        },
      },
    },
  },
});
