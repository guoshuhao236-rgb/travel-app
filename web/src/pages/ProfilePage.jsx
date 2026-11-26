import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { getToken, clearToken } from '../auth/token'
import { toggleTheme } from '../auth/theme'
import { request } from '../api/client'
import BottomNav from '../components/BottomNav'
import { DATA_STORE } from '../data/repository'
import { exportLegacyBackup, runLegacyMigration } from '../data/migration'

function decodeEmail(token) {
  try {
    const payload = JSON.parse(atob(token.split('.')[1]))
    return payload.email || ''
  } catch {
    return ''
  }
}

export default function ProfilePage() {
  const navigate = useNavigate()
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'))
  const [email, setEmail] = useState(() => {
    const t = getToken()
    return t ? decodeEmail(t) : ''
  })
  const [migrating, setMigrating] = useState(false)
  const [notice, setNotice] = useState('')
  const [backupInfo, setBackupInfo] = useState('')
  const [report, setReport] = useState(null)

  // token 里的 email 只是展示用；后端可用时以 /auth/me 为准
  useEffect(() => {
    request('/auth/me').then((me) => setEmail(me.email)).catch(() => {})
  }, [])

  function handleLogout() {
    clearToken()
    navigate('/login', { replace: true })
  }

  async function handleExportBackup() {
    setNotice('')
    setBackupInfo('')
    try {
      const result = await exportLegacyBackup()
      if (result.path) {
        setBackupInfo(`备份已保存：${result.path}`)
        return
      }
      const blob = new Blob([result.json], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = result.filename
      link.click()
      URL.revokeObjectURL(url)
      setBackupInfo(`备份已下载：${result.filename}`)
    } catch (err) {
      setNotice(`导出备份失败：${err.message}`)
    }
  }

  async function handleMigrate() {
    if (!window.confirm('将把旧 IndexedDB 数据复制到本机 SQLite（不会删除旧数据）。继续？')) return
    setMigrating(true)
    setNotice('')
    setReport(null)
    try {
      const result = await runLegacyMigration()
      setReport(result)
      setNotice('迁移完成')
    } catch (err) {
      setNotice(`迁移失败：${err.message}`)
    } finally {
      setMigrating(false)
    }
  }

  const initial = (email || '?')[0].toUpperCase()

  return (
    <div className="relative mx-auto min-h-dvh max-w-lg px-4 pb-24 pt-6">
      <header className="mb-4">
        <p className="eyebrow">Me · 我的</p>
        <h1 className="page-title text-gradient mt-1.5">我的</h1>
      </header>

      <div className="glass-card flex items-center gap-4 p-5">
        <div
          className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full text-2xl font-bold text-[color:var(--on-accent)] shadow-[var(--shadow-glow)]"
          style={{ backgroundImage: 'var(--grad-accent)' }}
        >
          {initial}
        </div>
        <div className="min-w-0">
          <p className="truncate font-semibold text-ink">{email || '未登录'}</p>
          <p className="mt-0.5 text-xs text-ink-faint">旅行家账户</p>
        </div>
      </div>

      <div className="glass-card mt-4 space-y-3 p-5">
        <div className="flex items-center justify-between">
          <span className="text-sm text-ink">深色模式</span>
          <button
            onClick={() => setDark(toggleTheme())}
            className={`h-6 w-11 rounded-full transition-colors ${
              dark ? 'bg-[var(--accent)]' : 'bg-[var(--border-strong)]'
            }`}
            aria-label="切换深浅主题"
          >
            <span
              className={`block h-5 w-5 translate-x-0.5 rounded-full bg-white shadow transition-transform ${
                dark ? 'translate-x-5' : ''
              }`}
            />
          </button>
        </div>
      </div>

      <div className="glass-card mt-4 space-y-3 p-5">
        <div className="flex items-center justify-between">
          <span className="text-sm font-semibold text-ink">本地数据</span>
          <span className="text-xs text-ink-faint">
            {DATA_STORE === 'sqlite' ? '安卓 SQLite' : '浏览器 IndexedDB'}
          </span>
        </div>
        <p className="text-xs text-ink-faint">
          迁移只把旧数据复制到本机 SQLite，不会删除旧 IndexedDB；可重复执行，已存在的数据会跳过。
        </p>
        <button
          onClick={handleExportBackup}
          className="btn btn-secondary w-full py-2 text-sm"
        >
          导出旧数据备份（JSON）
        </button>
        {DATA_STORE === 'sqlite' ? (
          <button
            onClick={handleMigrate}
            disabled={migrating}
            className="btn btn-primary w-full py-2 text-sm"
          >
            {migrating ? '迁移中…' : '迁移旧数据到本机 SQLite'}
          </button>
        ) : (
          <p className="text-xs text-ink-faint">旧数据迁移需在安卓 App 内执行，浏览器端继续使用 IndexedDB。</p>
        )}
        {backupInfo && <p className="break-all text-xs text-[color:var(--success)]">{backupInfo}</p>}
        {notice && <p className="text-xs text-ink-dim">{notice}</p>}
        {report && (
          <div className="space-y-1 rounded-lg bg-[var(--surface-sunken)] p-3 text-xs leading-5 text-ink-dim">
            <p>
              来源：足迹 {report.source.visits} / 行程 {report.source.trips} / 日程{' '}
              {report.source.trip_items} / 手账 {report.source.journals}
            </p>
            <p>
              导入：足迹 {report.imported.visits} / 行程 {report.imported.trips} / 日程{' '}
              {report.imported.tripItems} / 手账 {report.imported.journals}（已存在跳过{' '}
              {report.imported.skipped}）
            </p>
            <p>
              坐标缺失：{report.missingCoords}；图片：{report.images.total} 张（新写入{' '}
              {report.images.written}，复用 {report.images.reused}）
            </p>
            <p>失败条目：{report.failedEntries.length + report.images.failed.length}</p>
            {report.failedEntries.slice(0, 5).map((item, index) => (
              <p key={`${item.store}-${index}`} className="text-[color:var(--warn)]">
                {item.store} #{String(item.id)}：{item.reason}
              </p>
            ))}
            {report.backup.path && <p className="break-all">备份：{report.backup.path}</p>}
          </div>
        )}
      </div>

      <div className="mt-6 flex justify-center">
        <button
          onClick={handleLogout}
          className="btn btn-danger btn-sm px-6"
        >
          退出登录
        </button>
      </div>

      <BottomNav />
    </div>
  )
}
