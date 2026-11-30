import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { request } from '../api/client'
import { getToken } from '../auth/token'
import {
  compressImage,
  decodeEmail,
  getAvatar,
  getCompanionDays,
  readFileAsDataUrl,
  setAvatar,
  clearAvatar,
} from '../auth/profile'
import BottomNav from '../components/BottomNav'

function readError(err) {
  return err?.message || '操作失败，请重试'
}

export default function ProfileEditPage() {
  const fileRef = useRef(null)
  const [email] = useState(() => decodeEmail(getToken() || ''))
  const [avatar, setAvatarState] = useState(() => getAvatar())
  const [days] = useState(() => getCompanionDays())
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [showPwdModal, setShowPwdModal] = useState(false)
  const [pwdError, setPwdError] = useState('')
  const [savingPwd, setSavingPwd] = useState(false)
  const [oldPwd, setOldPwd] = useState('')
  const [newPwd, setNewPwd] = useState('')
  const [confirmPwd, setConfirmPwd] = useState('')

  const initial = (email || '?')[0].toUpperCase()

  async function handleAvatar(e) {
    const file = (e.target.files || [])[0]
    e.target.value = ''
    if (!file) return
    if (!file.type.startsWith('image/')) {
      setError('请选择图片文件')
      return
    }
    setError('')
    setNotice('')
    try {
      const raw = await readFileAsDataUrl(file)
      const compressed = await compressImage(raw)
      setAvatar(compressed)
      setAvatarState(compressed)
      setNotice('头像已更新')
    } catch (err) {
      setError(readError(err))
    }
  }

  function handleResetAvatar() {
    clearAvatar()
    setAvatarState('')
    setError('')
    setNotice('已恢复默认头像')
  }

  function openPwdModal() {
    setOldPwd('')
    setNewPwd('')
    setConfirmPwd('')
    setPwdError('')
    setNotice('')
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
      setPwdError(readError(err))
    } finally {
      setSavingPwd(false)
    }
  }

  return (
    <div className="relative mx-auto min-h-dvh max-w-lg px-4 pb-24 pt-6 md:max-w-3xl lg:max-w-5xl lg:px-8">
      <header className="mb-4">
        <Link to="/profile" className="btn btn-ghost btn-sm">← 返回</Link>
        <h1 className="mt-3 text-lg font-medium text-ink">个人资料</h1>
      </header>

      {error && <p className="notice notice-danger mb-3">{error}</p>}
      {notice && <p className="notice mb-3">{notice}</p>}

      <div className="glass-card flex flex-col items-center p-5">
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="relative h-20 w-20 shrink-0 overflow-hidden rounded-full border border-line"
          aria-label="上传头像"
        >
          {avatar ? (
            <img src={avatar} alt="头像" className="h-full w-full object-cover" />
          ) : (
            <span className="flex h-full w-full items-center justify-center text-2xl font-bold text-[color:var(--on-accent)]" style={{ backgroundImage: 'var(--grad-accent)' }}>
              {initial}
            </span>
          )}
        </button>
        <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleAvatar} />
        <p className="mt-3 text-sm text-ink">{email || '旅行家账户'}</p>
        <div className="btn-row mt-4 w-full">
          <button type="button" onClick={() => fileRef.current?.click()} className="btn btn-secondary btn-sm">上传照片</button>
          {avatar && (
            <button type="button" onClick={handleResetAvatar} className="btn btn-ghost btn-sm">恢复默认</button>
          )}
        </div>
      </div>

      <div className="glass-card mt-4 p-5">
        <div className="flex items-center justify-between">
          <span className="text-sm text-ink">陪伴天数</span>
          <span className="text-xl font-medium text-accent">{days} 天</span>
        </div>
      </div>

      <button
        onClick={openPwdModal}
        className="glass-card glass-card-hover mt-4 flex w-full items-center justify-between p-5 text-left"
      >
        <span className="text-sm text-ink">修改密码</span>
        <span className="shrink-0 text-ink-faint">›</span>
      </button>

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
                <label className="label" htmlFor="old-pwd">原密码</label>
                <input id="old-pwd" className="input" type="password" autoComplete="current-password" value={oldPwd} onChange={(e) => setOldPwd(e.target.value)} placeholder="输入当前密码" />
              </div>
              <div>
                <label className="label" htmlFor="new-pwd">新密码</label>
                <input id="new-pwd" className="input" type="password" autoComplete="new-password" value={newPwd} onChange={(e) => setNewPwd(e.target.value)} placeholder="至少 8 位" />
              </div>
              <div>
                <label className="label" htmlFor="confirm-pwd">确认新密码</label>
                <input id="confirm-pwd" className="input" type="password" autoComplete="new-password" value={confirmPwd} onChange={(e) => setConfirmPwd(e.target.value)} placeholder="再输入一次新密码" />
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
