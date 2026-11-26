import { getToken, clearToken } from '../auth/token'
import { API_BASE } from '../config'

export class ApiRequestError extends Error {
  constructor(message, status) {
    super(message)
    this.status = status
  }
}

export async function request(path, { method = 'GET', body } = {}) {
  const headers = { 'Content-Type': 'application/json' }
  const token = getToken()
  if (token) {
    headers.Authorization = `Bearer ${token}`
  }

  // 网页开发时 API_BASE 为空，path 保持相对路径（/auth/...），由 Vite 代理转发；
  // Android 打包时 API_BASE 为绝对地址，直接打到后端。
  let res
  try {
    res = await fetch(API_BASE + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    // fetch 在断网/DNS 失败时抛 TypeError，统一转成中文提示
    throw new ApiRequestError('网络连接失败，请检查网络', 0)
  }

  let data = null
  try {
    data = await res.json()
  } catch {
    // 空响应体或非法 JSON 时保持 data 为 null
  }

  if (!res.ok) {
    if (res.status === 401 && token && path !== '/auth/login') {
      clearToken()
      // 通知路由层统一跳转到登录页，避免过期 token 留在页面上导致空白/报错
      window.dispatchEvent(new CustomEvent('auth:expired'))
    }
    throw new ApiRequestError(data?.message || '请求失败，请稍后重试', res.status)
  }
  return data
}
