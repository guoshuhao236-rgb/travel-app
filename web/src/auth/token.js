const TOKEN_KEY = 'token'

// 勾选 7 天免登录 → localStorage（JWT 有效期即 7 天）
// 不勾选 → sessionStorage，关闭浏览器即失效
export function setToken(token, remember) {
  clearToken()
  ;(remember ? localStorage : sessionStorage).setItem(TOKEN_KEY, token)
}

export function getToken() {
  return sessionStorage.getItem(TOKEN_KEY) ?? localStorage.getItem(TOKEN_KEY)
}

export function clearToken() {
  sessionStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(TOKEN_KEY)
}
