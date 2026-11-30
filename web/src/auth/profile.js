const AVATAR_KEY = 'profile:avatar'
const INSTALL_KEY = 'profile:install_date'

// 头像与安装日期存本地，网页端与安卓 WebView 通用。
export function getAvatar() {
  return localStorage.getItem(AVATAR_KEY) || ''
}

export function setAvatar(dataUrl) {
  localStorage.setItem(AVATAR_KEY, dataUrl)
}

export function clearAvatar() {
  localStorage.removeItem(AVATAR_KEY)
}

export function getInstallDate() {
  let value = localStorage.getItem(INSTALL_KEY)
  if (!value) {
    value = new Date().toISOString().slice(0, 10)
    localStorage.setItem(INSTALL_KEY, value)
  }
  return value
}

// 陪伴天数：从首次打开当天算起，当天为第 1 天。
export function getCompanionDays() {
  const start = new Date(getInstallDate())
  const now = new Date()
  const a = Date.UTC(start.getFullYear(), start.getMonth(), start.getDate())
  const b = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
  return Math.max(1, Math.floor((b - a) / 86400000) + 1)
}

// 头像压到 256px JPEG，避免本地存储过大。
export function compressImage(dataUrl, maxSize = 256) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      const canvas = document.createElement('canvas')
      let { width, height } = img
      if (width > height) {
        height = Math.max(1, Math.round((height * maxSize) / width))
        width = maxSize
      } else {
        width = Math.max(1, Math.round((width * maxSize) / height))
        height = maxSize
      }
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        reject(new Error('图片处理失败'))
        return
      }
      ctx.drawImage(img, 0, 0, width, height)
      resolve(canvas.toDataURL('image/jpeg', 0.82))
    }
    img.onerror = () => reject(new Error('图片读取失败'))
    img.src = dataUrl
  })
}

export function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(new Error('图片读取失败'))
    reader.readAsDataURL(file)
  })
}

export function decodeEmail(token) {
  try {
    const payload = JSON.parse(atob(token.split('.')[1]))
    return payload.email || ''
  } catch {
    return ''
  }
}
