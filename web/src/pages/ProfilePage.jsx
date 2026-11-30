import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { getToken, clearToken } from '../auth/token'
import { toggleTheme } from '../auth/theme'
import { request } from '../api/client'
import BottomNav from '../components/BottomNav'
import { DATA_STORE } from '../data/repository'
import { exportLegacyBackup, runLegacyMigration } from '../data/migration'
import {
  compressImage,
  getAvatar,
  setAvatar,
  clearAvatar,
  getCompanionDays,
  readFileAsDataUrl,
} from '../auth/profile'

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
  const fileRef = useRef(null)
  const [avatar, setAvatarState] = useState(() => getAvatar())
  const [days] = useState(() => getCompanionDays())
  const [showPwdModal, setShowPwdModal] = useState(false)
  const [pwdError, setPwdError] = useState('')
  const [savingPwd, setSavingPwd] = useState(false)
  const [oldPwd, setOldPwd] = useState('')
  const [newPwd, setNewPwd] = useState('')
  const [confirmPwd, setConfirmPwd] = useState('')

  // token 里的 email 只是展示用；后端可用时以 /auth/me 为准
  useEffect(() => {
    request('/auth/me').then((me) => setEmail(me.email)).catch(() => {})
  }, [])

  function handleLogout() {
    clearToken()
    navigate('/login', { replace: true })
  }

  async function handleAvatar(e) {
    const file = (e.target.files || [])[0]
    e.target.value = ''
    if (!file) return
    if (!file.type.startsWith('image/')) {
      setNotice('请选择图片文件')
      return
    }
    try {
      const raw = await readFileAsDataUrl(file)
      const compressed = await compressImage(raw)
      setAvatar(compressed)
      setAvatarState(compressed)
      setNotice('头像已更新')
    } catch (err) {
      setNotice(err?.message || '图片读取失败')
    }
  }

  function handleResetAvatar() {
    clearAvatar()
    setAvatarState('')
    setNotice('已恢复默认头像')
  }

  function openPwdModal() {
    setOldPwd('')
    setNewPwd('')
    setConfirmPwd('')
    setPwdError('')
    setShowPwdModal(true)
  }

  function closePwdModal() {
    if (savingPwd) return
    setShowPwdModal(false)
    setPwdError('')
  }

  async function handleChangePassword(e) {
    e.preventDefault()
    setPwdError('')
    if (!oldPwd) {
      setPwdError('请输入原密码')
      return
    }
    if (!newPwd || newPwd.length < 8) {
      setPwdError('新密码至少 8 位')
      return
    }
    if (newPwd !== confirmPwd) {
      setPwdError('两次输入的新密码不一致')
      return
    }
    setSavingPwd(true)
    try {
      await request('/auth/change-password', {
        method: 'POST',
        body: { oldPassword: oldPwd, newPassword: newPwd },
      })
      setOldPwd('')
      setNewPwd('')
      setConfirmPwd('')
      setShowPwdModal(false)
      setNotice('密码已修改')
    } catch (err) {
      setPwdError(err?.message || '修改失败，请重试')
    } finally {
      setSavingPwd(false)
    }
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
    <div className="relative mx-auto min-h-dvh max-w-lg px-4 pb-24 pt-6 md:max-w-3xl lg:max-w-5xl lg:px-8">
      <header className="mb-4">
        <p className="eyebrow">Me · 我的</p>
        <h1 className="page-title text-gradient mt-1.5">我的</h1>
      </header>

      <div className="glass-card flex flex-col items-center p-5">
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full border border-line text-2xl font-bold text-[color:var(--on-accent)]"
          style={avatar ? undefined : { backgroundImage: 'var(--grad-accent)' }}
          aria-label="上传头像"
        >
          {avatar ? (
            <img src={avatar} alt="头像" className="h-full w-full object-cover" />
          ) : (
            initial
          )}
        </button>
        <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleAvatar} />
        <p className="mt-3 text-sm font-medium text-ink">{email || '未登录'}</p>
        <div className="btn-row mt-4 w-full">
          <button type="button" onClick={() => fileRef.current?.click()} className="btn btn-secondary btn-sm">上传照片</button>
          {avatar && (
            <button type="button" onClick={handleResetAvatar} className="btn btn-ghost btn-sm">恢复默认</button>
          )}
        </div>
      </div>

      <div className="glass-card mt-4 flex items-center justify-between p-5">
        <span className="text-sm text-ink">陪伴天数</span>
        <span className="text-xl font-medium text-accent">{days} 天</span>
      </div>

      <button
        onClick={openPwdModal}
        className="glass-card glass-card-hover mt-4 flex w-full items-center justify-between p-5 text-left"
      >
        <span className="text-sm text-ink">修改密码</span>
        <span className="shrink-0 text-ink-faint">›</span>
      </button>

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
        ) : null}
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

      {showPwdModal && (
        <div className="fixed inset-0 z-[2000] flex items-center justify-center bg-black/50 p-4" onClick={closePwdModal}>
          <div className="glass-card w-full max-w-sm p-5" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-semibold text-ink">修改密码</h2>
              <button type="button" onClick={closePwdModal} className="btn btn-ghost btn-icon btn-icon-sm" aria-label="关闭">×</button>
            </div>
            {pwdError && <p className="notice notice-danger mb-3">{pwdError}</p>}
            <form className="space-y-3" onSubmit={handleChangePassword}>
              <div>
                <label className="label" htmlFor="profile-old-pwd">原密码</label>
                <input id="profile-old-pwd" className="input" type="password" autoComplete="current-password" value={oldPwd} onChange={(e) => setOldPwd(e.target.value)} placeholder="输入当前密码" />
              </div>
              <div>
                <label className="label" htmlFor="profile-new-pwd">新密码</label>
                <input id="profile-new-pwd" className="input" type="password" autoComplete="new-password" value={newPwd} onChange={(e) => setNewPwd(e.target.value)} placeholder="至少 8 位" />
              </div>
              <div>
                <label className="label" htmlFor="profile-confirm-pwd">确认新密码</label>
                <input id="profile-confirm-pwd" className="input" type="password" autoComplete="new-password" value={confirmPwd} onChange={(e) => setConfirmPwd(e.target.value)} placeholder="再输入一次新密码" />
              </div>
              <div className="btn-row pt-1">
                <button type="button" onClick={closePwdModal} className="btn btn-secondary btn-sm">取消</button>
                <button type="submit" className="btn btn-primary btn-sm" disabled={savingPwd}>
                  {savingPwd ? '修改中…' : '确认修改'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
