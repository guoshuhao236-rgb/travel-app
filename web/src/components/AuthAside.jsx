import worldMapGold from '../assets/world-map-gold.png'
import worldMapBlueGold from '../assets/world-map-blue-gold.png'

// 登录/注册页桌面端左侧介绍栏。手机端（<768px）隐藏，不影响原页面。
export default function AuthAside() {
  return (
    <div className="relative hidden min-h-dvh flex-col justify-end overflow-hidden border-r border-line bg-[var(--bg-base)] p-12 md:flex">
      <div aria-hidden className="pointer-events-none absolute inset-0 opacity-50" style={{ backgroundImage: 'linear-gradient(var(--accent-soft) 1px,transparent 1px),linear-gradient(90deg,var(--accent-soft) 1px,transparent 1px)', backgroundSize: '32px 32px' }} />
      <div aria-hidden className="pointer-events-none absolute left-1/2 top-[5%] h-[400px] w-[400px] -translate-x-1/2 overflow-hidden rounded-full border border-line lg:h-[520px] lg:w-[520px]">
        <img
          src={worldMapBlueGold}
          alt=""
          draggable={false}
          className="h-full w-full select-none object-cover dark:hidden"
        />
        <img
          src={worldMapGold}
          alt=""
          draggable={false}
          className="hidden h-full w-full select-none object-cover dark:block"
        />
      </div>
      <div className="relative max-w-md">
        <p className="mb-4 text-sm font-medium text-accent">旅行家</p>
        <h2 className="text-4xl font-medium leading-tight tracking-tight text-ink">把去过的地方，<br />连成一条看得见的路线</h2>
        <p className="mt-5 text-sm text-ink-dim">在时间轴上记下每段足迹，也让世界地图亮起你去过的每一处。</p>
      </div>
    </div>
  )
}
