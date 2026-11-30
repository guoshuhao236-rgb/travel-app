import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import AuthAside from '../components/AuthAside'
import { request } from '../api/client'
import { setToken } from '../auth/token'
import TextField from '../components/TextField'
import ErrorMessage from '../components/ErrorMessage'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export default function LoginPage() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [remember, setRemember] = useState(true)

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
    setError('')
    setSubmitting(true)
    try {
      const data = await request('/auth/login', {
        method: 'POST',
        body: { email, password },
      })
      setToken(data.token, remember)
      navigate('/map', { replace: true })
    } catch (err) {
      if (err.status === 401) {
        setError('邮箱或密码错误，请检查后重试')
      } else if (err.status === 0) {
        setError('网络连接失败，请检查网络后重试')
      } else if (err.status >= 500) {
        setError('服务暂时不可用，请稍后再试')
      } else {
        setError(err.message || '登录失败，请重试')
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="relative flex min-h-dvh items-center justify-center overflow-hidden px-4 py-10 md:grid md:grid-cols-2 md:gap-0 md:px-0 md:py-0">
      <AuthAside />
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden md:hidden">
        <div className="aurora aurora-a" />
        <div className="aurora aurora-b" />
        <div className="tech-grid absolute inset-0" />
      </div>

      <div className="relative w-full max-w-sm md:mx-auto">
        <div className="mb-7 flex flex-col items-center text-center">
          <div className="mb-4 flex h-12 w-12 items-center justify-center">
            <svg
              viewBox="0 0 24 24"
              className="h-9 w-9 text-accent"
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
          <h1 className="text-gradient mt-2 text-2xl font-medium tracking-tight">登录旅行家</h1>
          <p className="mt-1.5 text-xs text-ink-faint">继续记录你的足迹</p>
        </div>

        <form onSubmit={handleSubmit} className="glass-card space-y-4 p-5 sm:p-6">
          <TextField label="邮箱" type="email" value={email} onChange={setEmail} placeholder="you@example.com" />
          <TextField label="密码" type="password" value={password} onChange={setPassword} placeholder="至少 8 位" />
          <label className="flex items-center gap-2 text-xs text-ink-dim">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
              className="h-4 w-4 rounded border border-line accent-[var(--accent)]"
            />
            7 天免登录
          </label>
          <ErrorMessage>{error}</ErrorMessage>
          <button type="submit" disabled={submitting} className="btn btn-primary w-full py-2.5">
            {submitting ? '登录中…' : '登录'}
          </button>
          <p className="pt-1 text-center text-xs text-ink-faint">
            还没有账号？
            <Link to="/register" className="ml-1 font-semibold text-accent hover:underline">
              注册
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
