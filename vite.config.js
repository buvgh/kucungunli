import { defineConfig } from 'vite'

// https://vitejs.dev/config/
export default defineConfig({
  // 本地开发配置 - 支持子路径访问
  base: '/inventory-management-system/',
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    // 确保构建输出适合静态部署
    rollupOptions: {
      output: {
        manualChunks: undefined
      }
    }
  },
  // 开发服务器配置
  server: {
    port: 5173,
    host: true
  }
})