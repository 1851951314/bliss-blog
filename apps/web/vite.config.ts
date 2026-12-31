/**
 * Vite 构建与开发代理配置
 * 重点优化小带宽（1–5 Mbps）首屏加载：
 *  - 将 markdown-it 与 highlight.js 单独拆分为异步 vendor chunk，首屏桌面壳不提前下载
 */
import path from 'path';
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src')
    }
  },
  server: {
    port: 5173,
    proxy: {
      // 开发环境将 API、上传资源与 RSS 无缝转发至 Fastify 后端
      '/api': {
        target: 'http://127.0.0.1:3001',
        changeOrigin: true
      },
      '/uploads': {
        target: 'http://127.0.0.1:3001',
        changeOrigin: true
      },
      '/rss.xml': {
        target: 'http://127.0.0.1:3001',
        changeOrigin: true
      }
    }
  },
  build: {
    target: 'es2020',
    cssCodeSplit: true,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/highlight.js') || id.includes('node_modules/markdown-it')) {
            return 'markdown-vendor';
          }
          if (id.includes('node_modules/vue') || id.includes('node_modules/pinia')) {
            return 'vue-vendor';
          }
        }
      }
    }
  }
});
