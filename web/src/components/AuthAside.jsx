// 登录/注册页桌面端左侧介绍栏。手机端（<768px）隐藏，不影响原页面。
export default function AuthAside() {
  return (
    <div className="relative hidden min-h-dvh flex-col justify-end overflow-hidden border-r border-line bg-[var(--bg-base)] p-12 md:flex">
      <div aria-hidden className="pointer-events-none absolute inset-0 opacity-50" style={{ backgroundImage: 'linear-gradient(var(--accent-soft) 1px,transparent 1px),linear-gradient(90deg,var(--accent-soft) 1px,transparent 1px)', backgroundSize: '32px 32px' }} />
      <div aria-hidden className="pointer-events-none absolute left-1/2 top-[16%] h-[280px] w-[280px] -translate-x-1/2 rounded-full border border-[color:var(--accent-border)] opacity-60">
        <svg viewBox="0 0 100 100" className="h-full w-full" fill="none" stroke="var(--accent)" strokeWidth="0.4" opacity="0.35">
          <ellipse cx="50" cy="50" rx="20" ry="50" /><ellipse cx="50" cy="50" rx="38" ry="50" />
          <path d="M0 50h100M8 25h84M8 75h84" />
        </svg>
      </div>
      <div className="relative max-w-md">
        <p className="mb-4 text-sm font-medium text-accent">旅行家</p>
        <h2 className="text-4xl font-medium leading-tight tracking-tight text-ink">把去过的地方，<br />连成一条看得见的路线</h2>
        <p className="mt-5 text-sm text-ink-dim">在时间轴上记录足迹，在点亮地图上看见你走过的国家与省份。数据本地优先，始终在你手中。</p>
      </div>
    </div>
  )
}
