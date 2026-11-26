import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { request } from '../api/client'
import { setToken } from '../auth/token'
import TextField from '../components/TextField'
import ErrorMessage from '../components/ErrorMessage'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export default function RegisterPage() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    if (!EMAIL_RE.test(email)) {
      setError('请输入正确的邮箱地址')
      return
    }
    if (password.length < 8) {
      setError('密码长度至少 8 位')
      return
    }
    if (password !== confirm) {
      setError('两次输入的密码不一致')
      return
    }
    setError('')
    setSubmitting(true)
    try {
      const data = await request('/auth/register', {
        method: 'POST',
        body: { email, password },
      })
      setToken(data.token, true)
      navigate('/', { replace: true })
    } catch (err) {
      setError(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="relative flex min-h-dvh items-center justify-center overflow-hidden px-4 py-10">
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="aurora aurora-a" />
        <div className="aurora aurora-b" />
        <div className="tech-grid absolute inset-0" />
      </div>

      <div className="relative w-full max-w-sm">
        <div className="mb-7 flex flex-col items-center text-center">
          <div className="relative mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-line bg-surface-2 shadow-[var(--shadow-glow)]">
            <span
              aria-hidden
              className="absolute inset-0 rounded-2xl opacity-20"
              style={{ backgroundImage: 'var(--grad-accent)' }}
            />
            <svg
              viewBox="0 0 24 24"
              className="relative h-7 w-7 text-accent"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              aria-hidden
            >
              <circle cx="12" cy="12" r="9" />
              <path d="M3.5 9h17M3.5 15h17" />
              <path d="M12 3c2.6 2.8 2.6 15.2 0 18M12 3c-2.6 2.8-2.6 15.2 0 18" />
            </svg>
          </div>
          <p className="eyebrow">Traveler · 旅行家</p>
          <h1 className="text-gradient mt-2 text-2xl font-semibold tracking-tight">创建账号</h1>
          <p className="mt-1.5 text-xs text-ink-faint">开启属于你的足迹时间轴</p>
        </div>

        <form onSubmit={handleSubmit} className="glass-card space-y-4 p-5 sm:p-6">
          <TextField label="邮箱" type="email" value={email} onChange={setEmail} placeholder="you@example.com" />
          <TextField label="密码" type="password" value={password} onChange={setPassword} placeholder="至少 8 位" />
          <TextField label="确认密码" type="password" value={confirm} onChange={setConfirm} placeholder="再输入一次" />
          <ErrorMessage>{error}</ErrorMessage>
          <button type="submit" disabled={submitting} className="btn btn-primary w-full py-2.5">
            {submitting ? '注册中…' : '注册'}
          </button>
          <p className="pt-1 text-center text-xs text-ink-faint">
            已有账号？
            <Link to="/login" className="ml-1 font-semibold text-accent hover:underline">
              登录
            </Link>
          </p>
        </form>

        <p className="mt-6 text-center text-[0.6875rem] tracking-[0.18em] text-ink-faint">
          本地优先 · 数据在你手中
        </p>
      </div>
    </div>
  )
}
