import { useEffect, useRef, useState } from 'react'
import BottomNav from './BottomNav'

// 纯 Canvas 点阵地球：无图片/模型/第三方依赖，离线可用。
// 大陆用粗略经纬度多边形生成点阵，自转只在展示期间运行，进入地图后立即停止。

const RAD = Math.PI / 180
const TILT = 18 * RAD

// 粗略大陆轮廓（lon, lat），只求观感可辨，不求地理精度
const LAND_POLYGONS = [
  // 北美
  [[-168, 66], [-158, 71], [-130, 70], [-110, 73], [-85, 73], [-62, 66], [-55, 52], [-66, 45],
    [-70, 41], [-81, 26], [-97, 18], [-105, 21], [-114, 30], [-124, 40], [-130, 54], [-145, 60], [-168, 66]],
  // 南美
  [[-81, 8], [-70, 11], [-60, 8], [-50, 0], [-35, -6], [-38, -22], [-48, -28], [-58, -38],
    [-70, -55], [-75, -48], [-72, -30], [-81, -5], [-81, 8]],
  // 非洲
  [[-17, 15], [-16, 28], [0, 36], [12, 37], [26, 31], [33, 31], [35, 23], [43, 12], [51, 12],
    [42, -2], [40, -16], [33, -28], [20, -35], [12, -18], [8, -2], [0, 5], [-8, 5], [-17, 15]],
  // 欧洲
  [[-10, 36], [-9, 44], [-2, 49], [2, 51], [8, 55], [10, 58], [20, 70], [30, 70], [40, 66],
    [30, 55], [28, 45], [20, 40], [12, 38], [0, 38], [-10, 36]],
  // 亚洲
  [[28, 45], [30, 68], [60, 75], [100, 78], [140, 72], [170, 68], [180, 62], [160, 50],
    [145, 45], [140, 35], [122, 25], [108, 10], [100, 5], [90, 8], [78, 8], [70, 25],
    [58, 25], [48, 38], [40, 42], [28, 45]],
  // 澳洲
  [[113, -22], [114, -33], [122, -35], [135, -35], [147, -38], [153, -28], [146, -17],
    [136, -12], [125, -14], [115, -20], [113, -22]],
  // 格陵兰
  [[-45, 60], [-25, 70], [-20, 82], [-50, 83], [-65, 78], [-58, 68], [-45, 60]],
  // 日本 / 英国 / 马达加斯加 / 新西兰 / 印尼
  [[130, 31], [135, 34], [141, 41], [145, 44], [142, 39], [136, 35], [132, 33], [130, 31]],
  [[-6, 50], [-2, 53], [-1, 58], [-5, 58], [-7, 54], [-6, 50]],
  [[43, -12], [50, -15], [48, -25], [44, -25], [43, -12]],
  [[172, -34], [178, -38], [174, -41], [170, -46], [166, -46], [170, -41], [172, -34]],
  [[95, 5], [120, 2], [140, -3], [135, -8], [115, -9], [100, -3], [95, 5]],
]

function insidePolygon(lon, lat, poly) {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
    const [xi, yi] = poly[i]
    const [xj, yj] = poly[j]
    if ((yi > lat) !== (yj > lat) && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) {
      inside = !inside
    }
  }
  return inside
}

let cachedPoints = null
function getLandPoints() {
  if (cachedPoints) return cachedPoints
  const points = []
  for (let lat = -78; lat <= 80; lat += 2.5) {
    for (let lon = -180; lon < 180; lon += 2.5) {
      // 确定性抖动，避免点阵呈规则网格
      const jLon = Math.sin(lat * 12.9898 + lon * 78.233) * 0.9
      const jLat = Math.cos(lat * 4.1414 + lon * 3.7) * 0.7
      if (LAND_POLYGONS.some((poly) => insidePolygon(lon + jLon, lat + jLat, poly))) {
        points.push({ lat: (lat + jLat) * RAD, lon: (lon + jLon) * RAD })
      }
    }
  }
  cachedPoints = points
  return points
}

const DARK_PALETTE = {
  dots: [
    'rgba(232,193,84,0.2)', 'rgba(232,193,84,0.38)', 'rgba(232,193,84,0.56)',
    'rgba(232,193,84,0.74)', 'rgba(232,193,84,0.88)', 'rgba(232,193,84,1)',
  ],
  ocean: ['#2a2110', '#171207', '#0b0804'],
  rim: 'rgba(212,175,55,0.55)',
  atmosphere: 'rgba(212,175,55,0.24)',
  highlight: 'rgba(244,236,219,0.22)',
  shade: 'rgba(6,5,2,0.55)',
  stars: true,
  sphere: 'dark',
}

const LIGHT_PALETTE = {
  dots: [
    'rgba(12,74,110,0.12)', 'rgba(12,74,110,0.22)', 'rgba(12,74,110,0.34)',
    'rgba(12,74,110,0.46)', 'rgba(12,74,110,0.58)', 'rgba(12,74,110,0.7)',
  ],
  ocean: ['#dbeafe', '#a8d8f6', '#7cc7f0'],
  rim: 'rgba(2,132,199,0.45)',
  atmosphere: 'rgba(14,165,233,0.16)',
  highlight: 'rgba(255,255,255,0.5)',
  shade: 'rgba(3,40,70,0.22)',
  stars: false,
  sphere: 'light',
}

export default function GlobeIntro({ onEnter }) {
  const canvasRef = useRef(null)
  const stopRef = useRef(() => {})
  const [leaving, setLeaving] = useState(false)
  const [dark] = useState(() => document.documentElement.classList.contains('dark'))

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const size = canvas.clientWidth || 320
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    canvas.width = Math.round(size * dpr)
    canvas.height = Math.round(size * dpr)
    const ctx = canvas.getContext('2d')
    ctx.scale(dpr, dpr)

    const palette = dark ? DARK_PALETTE : LIGHT_PALETTE
    const points = getLandPoints()
    const cx = size / 2
    const cy = size / 2
    const R = size * 0.29
    const cosT = Math.cos(TILT)
    const sinT = Math.sin(TILT)
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    // 固定星点，避免每帧重新随机
    const stars = []
    if (palette.stars) {
      let seed = 20261124
      const rand = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0
        return seed / 4294967296
      }
      for (let i = 0; i < 70; i += 1) {
        stars.push({ x: rand() * size, y: rand() * size, s: rand() * 1.2 + 0.3, a: rand() * 0.45 + 0.12 })
      }
    }

    function draw(rot) {
      ctx.clearRect(0, 0, size, size)

      if (palette.stars) {
        for (const s of stars) {
          ctx.fillStyle = `rgba(226,232,240,${s.a})`
          ctx.fillRect(s.x, s.y, s.s, s.s)
        }
      }

      // 大气辉光
      let g = ctx.createRadialGradient(cx, cy, R * 0.82, cx, cy, R * 1.4)
      g.addColorStop(0, palette.atmosphere)
      g.addColorStop(0.55, palette.atmosphere.replace(/[\d.]+\)$/, '0.07)'))
      g.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.arc(cx, cy, R * 1.4, 0, Math.PI * 2)
      ctx.fill()

      // 球体海洋底色
      g = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.4, R * 0.08, cx, cy, R)
      g.addColorStop(0, palette.ocean[0])
      g.addColorStop(0.55, palette.ocean[1])
      g.addColorStop(1, palette.ocean[2])
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.arc(cx, cy, R, 0, Math.PI * 2)
      ctx.fill()

      // 点阵大陆（按亮度分桶，减少 fillStyle 切换）
      ctx.save()
      ctx.beginPath()
      ctx.arc(cx, cy, R, 0, Math.PI * 2)
      ctx.clip()
      const buckets = [[], [], [], [], [], []]
      const dotSize = Math.max(1.2, size * 0.0042)
      for (const p of points) {
        const cl = Math.cos(p.lat)
        const x0 = cl * Math.sin(p.lon + rot)
        const y0 = Math.sin(p.lat)
        const z0 = cl * Math.cos(p.lon + rot)
        const y1 = y0 * cosT - z0 * sinT
        const z1 = y0 * sinT + z0 * cosT
        if (z1 <= 0.02) continue
        const lum = 0.35 + 0.65 * Math.max(0, x0 * -0.45 + y1 * 0.55 + z1 * 0.7)
        const alpha = Math.min(0.99, (0.18 + 0.82 * z1) * lum)
        const idx = Math.min(5, Math.floor(alpha * 6))
        buckets[idx].push(cx + x0 * R, cy - y1 * R)
      }
      for (let i = 0; i < buckets.length; i += 1) {
        const bucket = buckets[i]
        if (bucket.length === 0) continue
        ctx.fillStyle = palette.dots[i]
        ctx.beginPath()
        for (let k = 0; k < bucket.length; k += 2) {
          ctx.rect(bucket[k] - dotSize / 2, bucket[k + 1] - dotSize / 2, dotSize, dotSize)
        }
        ctx.fill()
      }

      // 左上高光
      g = ctx.createRadialGradient(cx - R * 0.4, cy - R * 0.45, R * 0.02, cx - R * 0.4, cy - R * 0.45, R * 0.95)
      g.addColorStop(0, palette.highlight)
      g.addColorStop(1, 'rgba(255,255,255,0)')
      ctx.fillStyle = g
      ctx.fillRect(cx - R, cy - R, R * 2, R * 2)

      // 右下暗部，增强球体感
      g = ctx.createRadialGradient(cx + R * 0.45, cy + R * 0.5, R * 0.1, cx + R * 0.45, cy + R * 0.5, R * 1.2)
      g.addColorStop(0, 'rgba(0,0,0,0)')
      g.addColorStop(1, palette.shade)
      ctx.fillStyle = g
      ctx.fillRect(cx - R, cy - R, R * 2, R * 2)
      ctx.restore()

      // 边缘轮廓
      ctx.strokeStyle = palette.rim
      ctx.lineWidth = 1.2
      ctx.beginPath()
      ctx.arc(cx, cy, R, 0, Math.PI * 2)
      ctx.stroke()
    }

    let raf = 0
    let last = performance.now()
    let rot = -0.6
    let stopped = false

    function frame(now) {
      if (stopped) return
      const dt = Math.min(now - last, 50)
      last = now
      if (!reduced) rot += dt * 0.00008
      draw(rot)
      raf = requestAnimationFrame(frame)
    }

    if (reduced) {
      draw(rot)
    } else {
      raf = requestAnimationFrame(frame)
    }

    function onVisibility() {
      if (document.hidden) {
        cancelAnimationFrame(raf)
        raf = 0
      } else if (!stopped && !reduced && raf === 0) {
        last = performance.now()
        raf = requestAnimationFrame(frame)
      }
    }
    document.addEventListener('visibilitychange', onVisibility)

    stopRef.current = () => {
      stopped = true
      cancelAnimationFrame(raf)
      raf = 0
    }

    return () => {
      stopped = true
      cancelAnimationFrame(raf)
      document.removeEventListener('visibilitychange', onVisibility)
      stopRef.current = () => {}
    }
  }, [dark])

  function enter() {
    if (leaving) return
    stopRef.current()
    setLeaving(true)
    window.setTimeout(() => onEnter(), 480)
  }

  const shell = dark
    ? 'bg-[radial-gradient(ellipse_at_50%_30%,#2a2110_0%,#120e07_55%,#070503_100%)]'
    : 'bg-[radial-gradient(ellipse_at_50%_30%,#ffffff_0%,#e4f2fd_55%,#cfe0f0_100%)]'

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label="进入地图"
      onClick={enter}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          enter()
        }
      }}
      className={`fixed inset-0 z-[2000] cursor-pointer select-none overflow-hidden outline-none ${shell}`}
    >
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="aurora aurora-a" />
        <div className="aurora aurora-b" />
        <div className="tech-grid absolute inset-0 opacity-70" />
      </div>

      <div
        className={`relative flex h-full flex-col items-center justify-center pb-20 transition-opacity duration-500 ${
          leaving ? 'pointer-events-none opacity-0' : 'opacity-100'
        }`}
      >
        <p className="eyebrow relative">Traveler</p>
        <h1 className="text-gradient relative mb-1 mt-2 text-xl font-semibold tracking-[0.26em]">旅行家</h1>
        <canvas ref={canvasRef} className="relative h-auto w-[92vw] max-w-[480px]" style={{ aspectRatio: '1 / 1' }} />
        <p className="relative mt-3 text-sm font-semibold text-ink">轻点进入地图</p>
        <p className="relative mt-1 text-xs text-ink-faint">你的足迹正在地球上</p>

        <div
          className="absolute inset-x-0 bottom-0 z-10"
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
        >
          <BottomNav />
        </div>
      </div>
    </div>
  )
}
