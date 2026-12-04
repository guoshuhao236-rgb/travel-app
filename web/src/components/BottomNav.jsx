import { NavLink } from 'react-router-dom'

const TABS = [
  {
    to: '/map',
    label: '地图',
    icon: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M3 12h18" />
        <path d="M12 3c2.6 2.6 4 5.6 4 9s-1.4 6.4-4 9c-2.6-2.6-4-5.6-4-9s1.4-6.4 4-9Z" />
      </>
    ),
  },
  {
    to: '/records',
    label: '记录',
    icon: (
      <>
        <rect x="4" y="4" width="16" height="16" rx="2" />
        <rect x="7.5" y="7" width="2" height="10" rx="1" fill="currentColor" stroke="none" />
        <rect x="11" y="7.5" width="6" height="1.6" rx="0.8" fill="currentColor" stroke="none" />
        <rect x="11" y="11.2" width="6" height="1.6" rx="0.8" fill="currentColor" stroke="none" />
        <rect x="11" y="14.9" width="4" height="1.6" rx="0.8" fill="currentColor" stroke="none" />
      </>
    ),
  },
  { to: '/trips', label: '行程', icon: 'M21 3 10.5 13.5 M21 3l-6.5 18-4-8-8-4L21 3Z' },
  { to: '/profile', label: '我的', icon: 'M12 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z M5 20a7 7 0 0 1 14 0' },
]

export default function BottomNav() {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 px-3 pb-[max(env(safe-area-inset-bottom),0.5rem)] md:hidden">
      <div className="mx-auto flex max-w-lg items-center gap-1 rounded-2xl border border-line bg-[var(--nav-bg)] p-1 shadow-[var(--shadow-float)] backdrop-blur-xl">
        {TABS.map((t) => (
          <NavLink
            key={t.to}
            to={t.to}
            className={({ isActive }) =>
              `relative flex flex-1 flex-col items-center gap-1 rounded-xl px-2 py-2 text-[0.6875rem] font-semibold tracking-wide transition-colors duration-200 ${
                isActive ? 'text-accent' : 'text-ink-faint hover:text-ink-dim'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <span
                  aria-hidden
                  className={`absolute inset-0 rounded-xl border transition-opacity duration-200 ${
                    isActive ? 'border-[color:var(--accent-border)] bg-accent-soft opacity-100' : 'border-transparent opacity-0'
                  }`}
                />
                <svg
                  viewBox="0 0 24 24"
                  className="relative h-[18px] w-[18px]"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden
                >
                  {typeof t.icon === 'string' ? <path d={t.icon} /> : t.icon}
                </svg>
                <span className="relative">{t.label}</span>
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  )
}
