'use client'
import { useEffect, useState, useRef, useCallback } from 'react'

interface RateData  { rate: number; change: number }
interface TRMData   { usd: RateData; eur: RateData; date: string }
interface HistPoint { date: string; rate: number }

function formatCOP(v: number) {
  return new Intl.NumberFormat('es-CO', { maximumFractionDigits: 0 }).format(v)
}

function fmtDate(d: string) {
  const [, m, day] = d.split('-')
  return `${day}/${m}`
}

/* ── Gráfico SVG ─────────────────────────────────────────────────────────── */
function LineChart({ history, color }: { history: HistPoint[]; color: string }) {
  if (history.length < 2) return (
    <div className="h-24 flex items-center justify-center text-zinc-600 text-xs">Sin datos suficientes</div>
  )

  const W = 340, H = 80, PAD = 6
  const rates = history.map(p => p.rate)
  const min   = Math.min(...rates)
  const max   = Math.max(...rates)
  const range = max - min || 1

  const pts = history.map((p, i) => ({
    x: PAD + (i / (history.length - 1)) * (W - PAD * 2),
    y: PAD + ((max - p.rate) / range) * (H - PAD * 2),
    ...p,
  }))

  const polyline = pts.map(p => `${p.x},${p.y}`).join(' ')
  const area = `M${pts[0].x},${H} ` +
    pts.map(p => `L${p.x},${p.y}`).join(' ') +
    ` L${pts[pts.length - 1].x},${H} Z`

  const last  = pts[pts.length - 1]
  const first = pts[0]
  const pct   = (((rates[rates.length - 1] - rates[0]) / rates[0]) * 100).toFixed(2)
  const up    = rates[rates.length - 1] >= rates[0]
  const avg   = Math.round(rates.reduce((s, r) => s + r, 0) / rates.length)

  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ height: 80 }}>
        <defs>
          <linearGradient id={`grad-${color}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.25" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        {/* Área rellena */}
        <path d={area} fill={`url(#grad-${color})`} />
        {/* Línea promedio */}
        {(() => {
          const avgY = PAD + ((max - avg) / range) * (H - PAD * 2)
          return <line x1={PAD} y1={avgY} x2={W - PAD} y2={avgY} stroke="#71717a" strokeWidth="0.8" strokeDasharray="3 3" />
        })()}
        {/* Línea */}
        <polyline points={polyline} fill="none" stroke={color} strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />
        {/* Punto final */}
        <circle cx={last.x} cy={last.y} r="3" fill={color} />
        {/* Punto inicial */}
        <circle cx={first.x} cy={first.y} r="2" fill={color} fillOpacity="0.5" />
      </svg>

      {/* Etiquetas eje X */}
      <div className="flex justify-between text-[10px] text-zinc-600 px-1.5 -mt-1">
        <span>{fmtDate(history[0].date)}</span>
        <span className={`font-semibold ${up ? 'text-emerald-400' : 'text-red-400'}`}>
          {up ? '▲' : '▼'} {Math.abs(Number(pct))}% (30d)
        </span>
        <span>{fmtDate(history[history.length - 1].date)}</span>
      </div>

      {/* Min / Prom / Max */}
      <div className="flex justify-between text-[10px] text-zinc-500 px-1.5 mt-1">
        <span>Mín: <span className="text-zinc-300">${formatCOP(min)}</span></span>
        <span>Prom: <span className="text-zinc-300">${formatCOP(avg)}</span></span>
        <span>Máx: <span className="text-zinc-300">${formatCOP(max)}</span></span>
      </div>
    </div>
  )
}

/* ── Panel desplegable ───────────────────────────────────────────────────── */
function ChartPanel({
  currency, label, icon, data, onClose
}: {
  currency: 'usd' | 'eur'
  label: string
  icon: string
  data: RateData
  onClose: () => void
}) {
  const [history, setHistory] = useState<HistPoint[]>([])
  const [loading, setLoading] = useState(true)
  const color = currency === 'usd' ? '#f59e0b' : '#60a5fa'
  const up    = data.change >= 0

  useEffect(() => {
    fetch(`/api/trm/history?currency=${currency}`)
      .then(r => r.json())
      .then(d => { setHistory(d.history ?? []); setLoading(false) })
      .catch(() => setLoading(false))
  }, [currency])

  return (
    <div className="absolute right-0 top-full mt-1 z-50 w-[380px] bg-zinc-950 border border-zinc-700 rounded-xl shadow-2xl overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-800">
        <div className="flex items-center gap-2">
          <span className="text-lg">{icon}</span>
          <span className="text-white font-semibold">{label} / COP</span>
          <span className={`text-xs px-1.5 py-0.5 rounded font-semibold ${up ? 'bg-emerald-500/20 text-emerald-400' : 'bg-red-500/20 text-red-400'}`}>
            {up ? '↑' : '↓'} {Math.abs(data.change).toFixed(2)}%
          </span>
        </div>
        <button onClick={onClose} className="text-zinc-500 hover:text-white text-lg leading-none">×</button>
      </div>

      {/* Tasa actual */}
      <div className="px-4 py-3 border-b border-zinc-800">
        <p className="text-2xl font-bold text-white tabular-nums">
          $ {formatCOP(data.rate)}
          <span className="text-sm text-zinc-500 font-normal ml-2">COP</span>
        </p>
        <p className="text-xs text-zinc-500 mt-0.5">
          1 {label} = ${formatCOP(data.rate)} pesos colombianos
        </p>
      </div>

      {/* Gráfico */}
      <div className="px-4 pt-3 pb-4">
        <p className="text-[10px] text-zinc-500 uppercase tracking-widest mb-2">Últimos 30 días</p>
        {loading ? (
          <div className="h-24 flex items-center justify-center">
            <div className="flex gap-1">
              {[0,1,2].map(i => (
                <div key={i} className="w-1.5 h-1.5 rounded-full bg-zinc-600 animate-bounce"
                  style={{ animationDelay: `${i * 0.15}s` }} />
              ))}
            </div>
          </div>
        ) : (
          <LineChart history={history} color={color} />
        )}
      </div>
    </div>
  )
}

/* ── Pill clickeable ─────────────────────────────────────────────────────── */
function RatePill({
  currency, label, icon, data, active, onClick
}: {
  currency: 'usd' | 'eur'
  label: string
  icon: string
  data: RateData
  active: boolean
  onClick: () => void
}) {
  const up    = data.change >= 0
  const color = up ? 'text-emerald-400' : 'text-red-400'
  const arrow = up ? '↑' : '↓'

  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border transition-all cursor-pointer select-none ${
        active
          ? 'bg-zinc-800 border-amber-500/50 shadow-[0_0_8px_rgba(245,158,11,0.15)]'
          : 'bg-zinc-900 border-zinc-800 hover:border-zinc-600 hover:bg-zinc-800/60'
      }`}
    >
      <span className="text-base leading-none">{icon}</span>
      <span className="text-zinc-400 text-xs font-semibold tracking-wide">{label}</span>
      <span className="text-white text-sm font-bold tabular-nums">${formatCOP(data.rate)}</span>
      <span className={`text-[11px] font-semibold flex items-center gap-0.5 ${color}`}>
        {arrow} {Math.abs(data.change).toFixed(2)}%
      </span>
    </button>
  )
}

/* ── Widget principal ────────────────────────────────────────────────────── */
export default function TRMWidget() {
  const [data,    setData]    = useState<TRMData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error,   setError]   = useState(false)
  const [open,    setOpen]    = useState<'usd' | 'eur' | null>(null)
  const wrapperRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    async function load() {
      try {
        setError(false)
        const res = await fetch('/api/trm')
        if (!res.ok) throw new Error()
        setData(await res.json())
      } catch { setError(true) }
      finally  { setLoading(false) }
    }
    load()
    const iv = setInterval(load, 3_600_000)
    return () => clearInterval(iv)
  }, [])

  // Cerrar al hacer clic fuera
  const handleOutsideClick = useCallback((e: MouseEvent) => {
    if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
      setOpen(null)
    }
  }, [])

  useEffect(() => {
    if (open) document.addEventListener('mousedown', handleOutsideClick)
    else      document.removeEventListener('mousedown', handleOutsideClick)
    return  () => document.removeEventListener('mousedown', handleOutsideClick)
  }, [open, handleOutsideClick])

  if (loading) return (
    <div className="flex items-center gap-2">
      {[0,1].map(i => <div key={i} className="h-8 w-40 bg-zinc-900 border border-zinc-800 rounded-lg animate-pulse" />)}
    </div>
  )

  if (error || !data) return null

  return (
    <div ref={wrapperRef} className="relative flex items-center gap-2">
      <span className="text-[10px] text-zinc-600 font-semibold tracking-widest uppercase mr-1">TRM DÍA ANTERIOR</span>

      <RatePill
        currency="usd" label="USD" icon="🇺🇸" data={data.usd}
        active={open === 'usd'}
        onClick={() => setOpen(p => p === 'usd' ? null : 'usd')}
      />
      <RatePill
        currency="eur" label="EUR" icon="🇪🇺" data={data.eur}
        active={open === 'eur'}
        onClick={() => setOpen(p => p === 'eur' ? null : 'eur')}
      />

      {open === 'usd' && (
        <ChartPanel currency="usd" label="USD" icon="🇺🇸" data={data.usd} onClose={() => setOpen(null)} />
      )}
      {open === 'eur' && (
        <ChartPanel currency="eur" label="EUR" icon="🇪🇺" data={data.eur} onClose={() => setOpen(null)} />
      )}
    </div>
  )
}
