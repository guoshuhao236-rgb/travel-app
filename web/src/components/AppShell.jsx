import { Outlet } from 'react-router-dom'
import Sidebar from './Sidebar'

// 桌面端：左侧固定导航 + 主区（flex-1 吃掉剩余宽度），平板与手机共用同一结构。
// 手机（<768px）Sidebar 隐藏，等价于没有这层壳，页面看到的仍是原来的窄列布局。
export default function AppShell() {
  return (
    <div className="flex min-h-dvh w-full">
      <Sidebar />
      <main className="relative min-w-0 flex-1 md:h-dvh md:overflow-y-auto">
        <Outlet />
      </main>
    </div>
  )
}
