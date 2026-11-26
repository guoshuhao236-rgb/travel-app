const THEME_KEY = 'theme'

export function applyTheme() {
  const saved = localStorage.getItem(THEME_KEY)
  const dark =
    saved === 'dark' ||
    (!saved && window.matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.classList.toggle('dark', dark)
  return dark
}

export function toggleTheme() {
  const dark = !document.documentElement.classList.contains('dark')
  localStorage.setItem(THEME_KEY, dark ? 'dark' : 'light')
  document.documentElement.classList.toggle('dark', dark)
  return dark
}
