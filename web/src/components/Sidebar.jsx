import { NavLink } from 'react-router-dom'

const TABS = [
  { to: '/', label: '足迹时间轴', icon: 'M3 12h18 M3 6h18 M3 18h12' },
  { to: '/records', label: '记录', icon: 'm12 3 9 5-9 5-9-5 9-5Z M3 13l9 5 9-5' },
  { to: '/trips', label: '行程', icon: 'M21 3 10.5 13.5 M21 3l-6.5 18-4-8-8-4L21 3Z' },
  { to: '/profile', label: '我的', icon: 'M12 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z M5 20a7 7 0 0 1 14 0' },
]

export default function Sidebar() {
  return (
    <aside className="sticky top-0 hidden h-dvh w-[72px] shrink-0 flex-col border-r border-line bg-[var(--nav-bg)] px-3 py-6 backdrop-blur-xl md:flex lg:w-[248px] lg:px-5">
      <NavLink to="/" className="mb-8 flex items-center justify-center gap-2.5 lg:justify-start">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-accent">
          <svg viewBox="0 0 24 24" className="h-4 w-4 text-[color:var(--on-accent)]" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
            <circle cx="12" cy="12" r="8" />
            <path d="M4 12h16M12 4c2.4 2.6 2.4 13.4 0 16M12 4c-2.4 2.6-2.4 13.4 0 16" />
          </svg>
        </span>
        <span className="hidden text-[17px] font-medium tracking-tight text-ink lg:inline">旅行家</span>
      </NavLink>

      <nav className="flex flex-col gap-1">
        <p className="mb-2 hidden px-3 font-mono text-[10px] tracking-wider text-ink-faint lg:block">WORKSPACE</p>
        {TABS.map((t) => (
          <NavLink
            key={t.to}
            to={t.to}
            end={t.to === '/'}
            title={t.label}
            className={({ isActive }) =>
              `flex h-10 items-center justify-center gap-3 rounded-[10px] px-3 text-sm font-medium transition-colors lg:justify-start ${
                isActive ? 'bg-accent-soft text-accent' : 'text-ink-dim hover:bg-[var(--surface-sunken)] hover:text-ink'
              }`
            }
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d={t.icon} />
            </svg>
            <span className="hidden lg:inline">{t.label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="mt-auto border-t border-line pt-4">
        <NavLink to="/profile" title="我的账户" className="flex items-center justify-center gap-2.5 lg:justify-start">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-medium text-[color:var(--on-accent)]">我</span>
          <span className="hidden min-w-0 flex-col leading-tight lg:flex">
            <span className="truncate text-xs font-medium text-ink">我的账户</span>
            <span className="text-[10px] text-ink-faint">本地数据</span>
          </span>
        </NavLink>
      </div>
    </aside>
  )
}
