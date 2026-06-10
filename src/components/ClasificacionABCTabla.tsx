'use client'
import { useState, useMemo } from 'react'
import type { ProductoABC } from '@/app/inventario/clasificacion-abc/page'

type Criterio = 'valor' | 'rotacion' | 'margen'

const CLASE_STYLES = {
  A: { bg: 'bg-green-500/15 border border-green-500/30',  text: 'text-green-400',  dot: 'bg-green-500',  desc: 'Alto impacto' },
  B: { bg: 'bg-amber-500/15 border border-amber-500/30',  text: 'text-amber-400',  dot: 'bg-amber-500',  desc: 'Impacto medio' },
  C: { bg: 'bg-zinc-800    border border-zinc-700',       text: 'text-zinc-400',   dot: 'bg-zinc-500',   desc: 'Bajo impacto' },
}

const fmtCOP = (v: number) =>
  new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(v)
const fmtNum = (v: number) =>
  new Intl.NumberFormat('es-CO', { maximumFractionDigits: 1 }).format(v)
const fmtPct = (v: number) => v.toFixed(1) + '%'

function clasificar(
  productos: ProductoABC[],
  criterio: Criterio,
): (ProductoABC & { clase: 'A' | 'B' | 'C'; pctAcum: number; metricaVal: number })[] {
  const getVal = (p: ProductoABC): number => {
    if (criterio === 'valor')    return p.valor
    if (criterio === 'rotacion') return p.rotacion
    if (criterio === 'margen')   return p.margen ?? 0
    return 0
  }

  const sorted = [...productos]
    .filter(p => getVal(p) > 0)
    .sort((a, b) => getVal(b) - getVal(a))

  const total = sorted.reduce((s, p) => s + getVal(p), 0)
  let acum = 0

  return sorted.map(p => {
    acum += getVal(p)
    const pctAcum = total > 0 ? (acum / total) * 100 : 0
    const clase: 'A' | 'B' | 'C' = pctAcum <= 80 ? 'A' : pctAcum <= 95 ? 'B' : 'C'
    return { ...p, clase, pctAcum, metricaVal: getVal(p) }
  })
}

export default function ClasificacionABCTabla({ productos }: { productos: ProductoABC[] }) {
  const [criterio, setCriterio] = useState<Criterio>('valor')
  const [busqueda, setBusqueda] = useState('')
  const [filtroClase, setFiltroClase] = useState<'Todos' | 'A' | 'B' | 'C'>('Todos')

  const clasificados = useMemo(() => clasificar(productos, criterio), [productos, criterio])

  const filtrados = useMemo(() => clasificados.filter(p => {
    if (filtroClase !== 'Todos' && p.clase !== filtroClase) return false
    if (busqueda) {
      const q = busqueda.toLowerCase()
      return (
        p.referencia.toLowerCase().includes(q) ||
        (p.descripcion ?? '').toLowerCase().includes(q) ||
        (p.marca ?? '').toLowerCase().includes(q)
      )
    }
    return true
  }), [clasificados, filtroClase, busqueda])

  // ── KPIs globales ──────────────────────────────────────────
  const kpis = useMemo(() => {
    const byClase = { A: clasificados.filter(p => p.clase === 'A'), B: clasificados.filter(p => p.clase === 'B'), C: clasificados.filter(p => p.clase === 'C') }
    const totalValor = clasificados.reduce((s, p) => s + p.valor, 0)
    return { byClase, totalValor, total: clasificados.length }
  }, [clasificados])

  const CRITERIOS: { key: Criterio; label: string; desc: string }[] = [
    { key: 'valor',    label: 'Valor inventario',  desc: 'Stock × Costo promedio COP' },
    { key: 'rotacion', label: 'Rotación (90 d)',    desc: 'Unidades salidas en 90 días' },
    { key: 'margen',   label: 'Margen bruto',       desc: '(Precio − Costo) / Precio' },
  ]

  return (
    <div className="space-y-6">

      {/* ── Selector de criterio ── */}
      <div className="grid grid-cols-3 gap-3">
        {CRITERIOS.map(c => (
          <button key={c.key} onClick={() => setCriterio(c.key)}
            className={`px-4 py-3 rounded-xl border text-left transition-all ${
              criterio === c.key
                ? 'bg-amber-500/10 border-amber-500/50 text-amber-300'
                : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:border-zinc-600'
            }`}>
            <p className="text-sm font-bold">{c.label}</p>
            <p className="text-[11px] mt-0.5 opacity-70">{c.desc}</p>
          </button>
        ))}
      </div>

      {/* ── KPIs por clase ── */}
      <div className="grid grid-cols-3 gap-4">
        {(['A', 'B', 'C'] as const).map(clase => {
          const items  = kpis.byClase[clase]
          const valor  = items.reduce((s, p) => s + p.valor, 0)
          const pctSKU = kpis.total > 0 ? (items.length / kpis.total) * 100 : 0
          const pctVal = kpis.totalValor > 0 ? (valor / kpis.totalValor) * 100 : 0
          const cfg    = CLASE_STYLES[clase]
          return (
            <div key={clase} className={`${cfg.bg} rounded-xl p-5`}>
              <div className="flex items-center gap-3 mb-3">
                <span className={`w-3 h-3 rounded-full ${cfg.dot}`} />
                <span className={`text-xl font-black ${cfg.text}`}>Clase {clase}</span>
                <span className="ml-auto text-xs text-zinc-500">{cfg.desc}</span>
              </div>
              <div className="space-y-1">
                <p className="text-2xl font-bold text-white">{items.length} <span className="text-sm font-normal text-zinc-400">SKUs</span></p>
                <p className="text-xs text-zinc-500">{fmtPct(pctSKU)} del catálogo</p>
                <div className="h-px bg-zinc-800 my-2" />
                <p className="text-sm font-mono font-bold text-white">{fmtCOP(valor)}</p>
                <p className="text-xs text-zinc-500">{fmtPct(pctVal)} del valor total</p>
              </div>
            </div>
          )
        })}
      </div>

      {/* ── Filtros ── */}
      <div className="flex flex-wrap gap-3 items-center">
        <input
          value={busqueda}
          onChange={e => setBusqueda(e.target.value)}
          placeholder="Buscar referencia, descripción o marca…"
          className="flex-1 min-w-[220px] bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-amber-500"
        />
        <div className="flex gap-1">
          {(['Todos', 'A', 'B', 'C'] as const).map(c => (
            <button key={c} onClick={() => setFiltroClase(c)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                filtroClase === c
                  ? 'bg-amber-500 text-black'
                  : 'bg-zinc-900 border border-zinc-700 text-zinc-400 hover:text-white'
              }`}>
              {c === 'Todos' ? 'Todos' : `Clase ${c}`}
            </button>
          ))}
        </div>
        <span className="text-zinc-600 text-xs ml-auto">{filtrados.length} productos</span>
      </div>

      {/* ── Tabla ── */}
      <div className="bg-zinc-950 border border-zinc-800 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-zinc-500 uppercase tracking-wider border-b border-zinc-800 bg-zinc-900/40">
                <th className="text-center px-4 py-3 w-10">#</th>
                <th className="text-center px-3 py-3 w-14">Clase</th>
                <th className="text-left px-4 py-3">Referencia</th>
                <th className="text-left px-4 py-3">Descripción</th>
                <th className="text-left px-3 py-3">Marca</th>
                <th className="text-right px-4 py-3">Stock</th>
                <th className="text-right px-4 py-3">Costo COP</th>
                <th className="text-right px-4 py-3">Valor inv.</th>
                <th className="text-right px-4 py-3">Rotación 90d</th>
                <th className="text-right px-4 py-3">Margen %</th>
                <th className="text-right px-4 py-3">% Acum.</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/50">
              {filtrados.map((p, i) => {
                const cfg = CLASE_STYLES[p.clase]
                return (
                  <tr key={p.referencia} className="hover:bg-zinc-900/40 transition-colors">
                    <td className="px-4 py-2.5 text-center text-zinc-600 tabular-nums">{i + 1}</td>
                    <td className="px-3 py-2.5 text-center">
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black ${cfg.bg} ${cfg.text}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${cfg.dot}`} />
                        {p.clase}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 font-mono font-bold text-amber-400">{p.referencia}</td>
                    <td className="px-4 py-2.5 text-white max-w-[200px]">
                      <span className="block truncate" title={p.descripcion ?? ''}>{p.descripcion ?? '—'}</span>
                    </td>
                    <td className="px-3 py-2.5 text-zinc-400">{p.marca ?? '—'}</td>
                    <td className="px-4 py-2.5 text-right font-mono text-white tabular-nums">{fmtNum(p.stock)}</td>
                    <td className="px-4 py-2.5 text-right font-mono text-zinc-300 tabular-nums">
                      {p.costo > 0 ? fmtCOP(p.costo) : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold text-white tabular-nums">
                      {p.valor > 0 ? fmtCOP(p.valor) : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">
                      <span className={p.rotacion > 0 ? 'text-green-400 font-semibold' : 'text-zinc-600'}>
                        {p.rotacion > 0 ? fmtNum(p.rotacion) : '—'}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">
                      {p.margen != null
                        ? <span className={p.margen >= 30 ? 'text-green-400 font-semibold' : p.margen >= 15 ? 'text-amber-400' : 'text-red-400'}>{fmtPct(p.margen)}</span>
                        : <span className="text-zinc-600">—</span>}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">
                      <div className="flex items-center justify-end gap-2">
                        <div className="w-12 bg-zinc-800 rounded-full h-1 overflow-hidden">
                          <div className={`h-full ${cfg.dot}`} style={{ width: `${Math.min(p.pctAcum, 100)}%` }} />
                        </div>
                        <span className="text-zinc-400 w-10 text-right">{fmtPct(p.pctAcum)}</span>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        {filtrados.length === 0 && (
          <div className="py-16 text-center">
            <p className="text-zinc-500">Sin productos con {criterio === 'valor' ? 'valor de inventario' : criterio === 'rotacion' ? 'rotación' : 'margen'} registrado</p>
          </div>
        )}
      </div>

      {/* Nota metodológica */}
      <p className="text-[11px] text-zinc-600 leading-relaxed">
        <span className="font-bold text-zinc-500">Metodología Pareto:</span>{' '}
        Clase A = primeras referencias que acumulan el 80% del {criterio === 'valor' ? 'valor de inventario' : criterio === 'rotacion' ? 'volumen de salidas' : 'margen bruto'} ·
        Clase B = 80–95% · Clase C = 95–100%.
        {criterio === 'rotacion' && ' Rotación calculada sobre movimientos de tipo SALIDA de los últimos 90 días.'}
        {criterio === 'margen'   && ' Margen = (Precio venta − Costo promedio COP) / Precio venta × 100.'}
        {criterio === 'valor'    && ' Valor = Stock disponible × Costo promedio COP.'}
      </p>
    </div>
  )
}
