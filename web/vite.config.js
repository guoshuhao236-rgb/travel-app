import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      '/auth': {
        target: 'http://localhost:8080',
        changeOrigin: true,
        // 手机浏览器通过局域网 IP 访问本页时，浏览器会带 Origin: http://10.x.x.x:5174，
        // 后端 CORS 默认不认这个来源；代理转发前移除 Origin，由同源代理规避跨域校验。
        configure: (proxy) => {
          proxy.on('proxyReq', (proxyReq) => proxyReq.removeHeader('origin'))
        },
      },
    },
  },
})
