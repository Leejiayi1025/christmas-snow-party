import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import legacy from '@vitejs/plugin-legacy';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    // 让老一些的 iPhone（iOS 12+ Safari）和安卓 / 微信内置浏览器也能跑起来：
    // 现代浏览器拿到降级到 chrome80/safari13 的语法 + 少量 API polyfill；更老的浏览器走 nomodule + SystemJS 包
    legacy({
      targets: ['defaults', 'iOS >= 12', 'Android >= 6'],
      modernTargets: ['chrome >= 80', 'safari >= 13', 'ios >= 13', 'firefox >= 78', 'edge >= 80'],
      modernPolyfills: true,
      renderLegacyChunks: true,
    }),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'script',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: '圣诞雪夜派对 · 双人联机小游戏',
        short_name: '雪夜派对',
        description: '两个人的圣诞联机小游戏：雪球大作战、雪橇冲刺、雪地打地鼠、极光反应、极地弹射、你画我猜、心有灵犀、真心话、雪夜灯谜、雪夜四子棋、圣诞翻翻乐、雪夜迷宫、雪花记忆、雪球速算 14 款双人小游戏。',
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
        // 只预缓存图标 / manifest 这类很小的静态资源。
        // JS / CSS / HTML 不放进 Service Worker 缓存：每次打开都直接走网络拿最新版本
        // （避免旧版缓存的 index.html 让手机一直停留在旧代码上，也避免首次安装时下载几 MB 拖慢加载）。
        globPatterns: ['**/*.{ico,png,svg,webmanifest}'],
        globIgnores: ['share-poster.png'],
        navigateFallback: null,
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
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
