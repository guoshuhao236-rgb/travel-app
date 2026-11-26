import { Capacitor } from '@capacitor/core'

// 接口基址配置
// ─────────────────────────────────────────────────────────────
// 网页：留空，请求走同源 /auth/*（开发时由 Vite 代理到 8080，部署时由 Nginx 反代）。
// Android：必须写后端真实地址，否则手机里的 http://localhost 指向手机自身。
//   在 web/.env.local 里配置 VITE_API_BASE=http://<电脑局域网IP>:8080（不会被提交）。
//   电脑 IP 变化后只需改这一处，再执行 npm run build:mobile。
export const IS_NATIVE = typeof window !== 'undefined' && Capacitor.isNativePlatform()

// 网页始终走同源代理，原生端才使用 .env.local 里配置的绝对地址
export const API_BASE = IS_NATIVE ? import.meta.env.VITE_API_BASE || '' : ''

