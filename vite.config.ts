import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import pkg from './package.json'

// GitHub Pages 项目站点部署在 /JLPT-Helper/ 子路径下。
const base = '/JLPT-Helper/'

export default defineConfig({
  base,
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __BUILD_TIME__: JSON.stringify(new Date().toISOString()),
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // 由应用内的 UpdatePrompt 提示用户确认后再更新，避免新旧代码与数据混用。
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['icon.svg', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'],
      manifest: {
        name: 'JLPT Helper',
        short_name: 'JLPT Helper',
        description: '基于 OpenJLPT 数据集的中文 JLPT 备考工具',
        lang: 'zh-CN',
        theme_color: '#B23A2E',
        background_color: '#F6F3EC',
        display: 'standalone',
        start_url: base,
        scope: base,
        icons: [
          {
            src: `${base}icon-192.png`,
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: `${base}icon-512.png`,
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: `${base}icon-512.png`,
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
          {
            src: `${base}icon.svg`,
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any',
          },
        ],
      },
      workbox: {
        // 预缓存全部数据文件，安装后即可完全离线使用。
        globPatterns: ['**/*.{js,css,html,svg,png,json}'],
        // reading.n3.json 约 2.6MB，超过 Workbox 默认的 2MB 上限会被跳过。
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
      },
    }),
  ],
})
