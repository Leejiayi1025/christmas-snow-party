import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'script',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: '圣诞雪夜派对 · 双人联机小游戏',
        short_name: '雪夜派对',
        description: '两个人的圣诞联机小游戏：雪球大作战、雪橇冲刺、雪地打地鼠、你画我猜、心有灵犀、你问我答、雪夜四子棋、圣诞翻翻乐 8 款双人小游戏。',
        theme_color: '#081428',
        background_color: '#081428',
        display: 'standalone',
        orientation: 'portrait',
        lang: 'zh-CN',
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,jpg,jpeg,svg,webp}'],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        runtimeCaching: [
          {
            urlPattern: /\.(?:woff2?|ttf)$/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'snow-party-fonts',
              expiration: { maxEntries: 80, maxAgeSeconds: 31536000 },
            },
          },
        ],
      },
    }),
  ],
  server: { host: '0.0.0.0', port: 5174 },
  preview: { host: '0.0.0.0', port: 4175 },
});
