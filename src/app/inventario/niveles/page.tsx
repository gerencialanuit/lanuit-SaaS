import { supabase } from '@/lib/supabase'
import Link from 'next/link'

export const revalidate = 30

/* ── helpers ──────────────────────────────────────────────────────────────── */
const fmtNum = (n: number) => n.toLocaleString('es-CO')
const fmtCOP = (n: number) =>
  new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(n)

/* ── semáforo de stock ────────────────────────────────────────────────────── */
type Semaforo = 'CRITICO' | 'BAJO' | 'NORMAL' | 'ALTO' | 'SIN_LIMITES'

function getSemaforo(stock: number, min: number | null, max: number | null, seg: number | null): Semaforo {
  if (min == null && max == null) return 'SIN_LIMITES'
  const ptoReorden = seg != null ? seg + (min ?? 0) : (min ?? 0)
  if (stock <= 0)              return 'CRITICO'
  if (min != null && stock < min)     return 'CRITICO'
  if (stock <= ptoReorden)            return 'BAJO'
  if (max != null && stock > max)     return 'ALTO'
  return 'NORMAL'
}

const SEMAFORO_STYLES: Record<Semaforo, { badge: string; row: string; label: string }> = {
  'CRITICO':    { badge: 'bg-red-500/20 text-red-400 border border-red-500/30',      row: 'bg-red-950/10',    label: 'Crítico'     },
  'BAJO':       { badge: 'bg-orange-500/20 text-orange-400 border border-orange-500/30', row: 'bg-orange-950/5', label: 'Bajo mínimo' },
  'NORMAL':     { badge: 'bg-green-500/20 text-green-400 border border-green-500/30', row: '',                  label: 'Normal'      },
  'ALTO':       { badge: 'bg-blue-500/20 text-blue-400 border border-blue-500/30',   row: 'bg-blue-950/5',    label: 'Sobre máx.'  },
  'SIN_LIMITES':{ badge: 'bg-zinc-800 text-zinc-400 border border-zinc-700',          row: '',                  label: 'Sin límites' },
}

/* ── barra visual de stock ────────────────────────────────────────────────── */
function StockBar({ stock, min, max, seg }: { stock: number; min: number | null; max: number | null; seg: number | null }) {
  if (min == null && max == null) return null
  const tope      = Math.max(stock, max ?? stock, (min ?? 0) * 2, 1)
  const pctStock  = Math.min(100, (stock / tope) * 100)
  const pctMin    = min  != null ? (min  / tope) * 100 : null
  const pctMax    = max  != null ? (max  / tope) * 100 : null
  const pctSeg    = seg  != null ? ((seg + (min ?? 0)) / tope) * 100 : null
  const semaforo  = getSemaforo(stock, min, max, seg)

  const barColor = semaforo === 'CRITICO' ? 'bg-red-500'
    : semaforo === 'BAJO'    ? 'bg-orange-400'
    : semaforo === 'ALTO'    ? 'bg-blue-400'
    : 'bg-green-400'

  return (
    <div className="relative h-2 w-full bg-zinc-800 rounded-full overflow-visible mt-1.5">
      {/* Barra de stock */}
      <div className={`h-full rounded-full ${barColor}`} style={{ width: `${pctStock}%` }} />
      {/* Línea mínimo */}
      {pctMin != null && (
        <div className="absolute top-0 bottom-0 w-px bg-red-400 opacity-70" style={{ left: `${pctMin}%` }} title={`Mín: ${fmtNum(min!)}`} />
      )}
      {/* Línea punto de reorden */}
      {pctSeg != null && (
        <div className="absolute top-0 bottom-0 w-px bg-orange-400 opacity-70" style={{ left: `${pctSeg}%` }} title={`Reorden: ${fmtNum((seg ?? 0) + (min ?? 0))}`} />
      )}
      {/* Línea máximo */}
      {pctMax != null && pctMax <= 100 && (
        <div className="absolute top-0 bottom-0 w-px bg-blue-400 opacity-60" style={{ left: `${pctMax}%` }} title={`Máx: ${fmtNum(max!)}`} />
      )}
    </div>
  )
}

/* ── página ──────────────────────────────────────────────────────────────── */
export default async function NivelesStockPage({
  searchParams,
}: {
  searchParams: Promise<{ estado?: string; linea?: string; ref?: string }>
}) {
  const sp          = await searchParams
  const filtEstado  = (sp.estado ?? '').trim()   // CRITICO | BAJO | NORMAL | ALTO | SIN_LIMITES
  const filtLinea   = (sp.linea  ?? '').trim()
  const filtRef     = (sp.ref    ?? '').trim().toUpperCase()

  /* ── fetch ────────────────────────────────────────────────────────────── */
  const { data: productos } = await supabase
    .from('productos')
    .select('referencia, descripcion, linea, marca, unidad_medida, moneda, costo_promedio, costo_unitario, stock_min, stock_max, stock_seguridad, lead_time_dias')
    .eq('activo', true)
    .order('linea')
    .order('referencia')

  const { data: stocks } = await supabase
    .from('inventario_resumen')
    .select('referencia, cantidad_total, cantidad_reservada, cantidad_disponible')

  const stockMap: Record<string, { total: number; reservado: number; disponible: number }> = {}
  for (const s of stocks ?? []) {
    stockMap[s.referencia] = {
      total:      Number(s.cantidad_total      ?? 0),
      reservado:  Number(s.cantidad_reservada  ?? 0),
      disponible: Number(s.cantidad_disponible ?? 0),
    }
  }

  /* ── construir filas con semáforo ───────────────────────────────────────── */
  type Fila = {
    referencia:    string
    descripcion:   string | null
    linea:         string | null
    marca:         string | null
    unidad_medida: string | null
    moneda:        string | null
    costo:         number
    stock:         number
    reservado:     number
    disponible:    number
    stock_min:     number | null
    stock_max:     number | null
    stock_seg:     number | null
    lead_time:     number | null
    pto_reorden:   number | null
    semaforo:      Semaforo
    dias_cobertura: number | null
  }

  let filas: Fila[] = (productos ?? []).map(p => {
    const s           = stockMap[p.referencia] ?? { total: 0, reservado: 0, disponible: 0 }
    const min         = p.stock_min       != null ? Number(p.stock_min)       : null
    const max         = p.stock_max       != null ? Number(p.stock_max)       : null
    const seg         = p.stock_seguridad != null ? Number(p.stock_seguridad) : null
    const lead        = p.lead_time_dias  != null ? Number(p.lead_time_dias)  : null
    const semaforo    = getSemaforo(s.total, min, max, seg)
    const ptoReorden  = min != null ? min + (seg ?? 0) : null
    const costo       = Number(p.costo_promedio ?? p.costo_unitario ?? 0)

    // Días de cobertura = disponible / (ventas diarias promedio)
    // Por ahora usamos una aproximación: no hay datos de ventas aquí, se deja null
    // Se calculará en un futuro cuando tengamos historial de consumo

    return {
      referencia:    p.referencia,
      descripcion:   p.descripcion,
      linea:         p.linea,
      marca:         p.marca,
      unidad_medida: p.unidad_medida,
      moneda:        p.moneda,
      costo,
      stock:         s.total,
      reservado:     s.reservado,
      disponible:    s.disponible,
      stock_min:     min,
      stock_max:     max,
      stock_seg:     seg,
      lead_time:     lead,
      pto_reorden:   ptoReorden,
      semaforo,
      dias_cobertura: null,
    }
  })

  /* ── aplicar filtros ────────────────────────────────────────────────────── */
  if (filtEstado) filas = filas.filter(f => f.semaforo === filtEstado)
  if (filtLinea)  filas = filas.filter(f => f.linea  === filtLinea)
  if (filtRef)    filas = filas.filter(f => f.referencia.includes(filtRef))

  /* ── KPIs ───────────────────────────────────────────────────────────────── */
  const total      = filas.length
  const criticos   = filas.filter(f => f.semaforo === 'CRITICO').length
  const bajos      = filas.filter(f => f.semaforo === 'BAJO').length
  const altos      = filas.filter(f => f.semaforo === 'ALTO').length
  const sinLimites = filas.filter(f => f.semaforo === 'SIN_LIMITES').length
  const alertas    = criticos + bajos

  // Ordenar: CRITICO primero, luego BAJO, ALTO, NORMAL, SIN_LIMITES
  const ORDEN: Record<Semaforo, number> = { CRITICO: 0, BAJO: 1, ALTO: 2, NORMAL: 3, SIN_LIMITES: 4 }
  filas = filas.sort((a, b) => ORDEN[a.semaforo] - ORDEN[b.semaforo])

  /* ── opciones de filtro ─────────────────────────────────────────────────── */
  const { data: lineasRaw } = await supabase
    .from('productos')
    .select('linea')
    .eq('activo', true)
    .not('linea', 'is', null)
  const lineasUnicas = [...new Set((lineasRaw ?? []).map(p => p.linea))].sort() as string[]
  const hayFiltros   = !!(filtEstado || filtLinea || filtRef)

  /* ── render ──────────────────────────────────────────────────────────────── */
  return (
    <div className="space-y-6">

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">Niveles de Stock</h1>
          <p className="text-zinc-400 text-sm mt-0.5">Mínimos, máximos y punto de reorden por producto</p>
        </div>
        <Link href="/inventario"
          className="text-xs text-zinc-400 hover:text-zinc-300 border border-zinc-800 px-3 py-1.5 rounded-lg transition-colors">
          ← Inventario
        </Link>
      </div>

      {/* Alertas banner — solo si hay críticos o bajos */}
      {alertas > 0 && (
        <div className={`rounded-xl border px-5 py-4 flex items-center justify-between ${criticos > 0 ? 'bg-red-950/20 border-red-500/30' : 'bg-orange-950/20 border-orange-500/30'}`}>
          <div className="flex items-center gap-3">
            <span className="text-2xl">{criticos > 0 ? '🚨' : '⚠️'}</span>
            <div>
              <p className={`font-semibold text-sm ${criticos > 0 ? 'text-red-400' : 'text-orange-400'}`}>
                {alertas} producto{alertas !== 1 ? 's' : ''} requieren atención
              </p>
              <p className="text-xs text-zinc-400 mt-0.5">
                {criticos > 0 && <span className="text-red-400 font-semibold">{criticos} crítico{criticos !== 1 ? 's' : ''}</span>}
                {criticos > 0 && bajos > 0 && <span className="text-zinc-400"> · </span>}
                {bajos   > 0 && <span className="text-orange-400 font-semibold">{bajos} bajo mínimo</span>}
              </p>
            </div>
          </div>
          {!filtEstado && (
            <Link href="/inventario/niveles?estado=CRITICO"
              className="text-xs text-red-400 hover:text-red-300 border border-red-500/30 px-3 py-1.5 rounded-lg transition-colors">
              Ver críticos →
            </Link>
          )}
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-5 gap-3">
        {[
          { label: 'Total SKUs',     value: fmtNum(total),      color: 'border-zinc-700',    text: 'text-white'      },
          { label: '🔴 Críticos',    value: fmtNum(criticos),   color: 'border-red-500',     text: 'text-red-400'    },
          { label: '🟠 Bajo mín.',   value: fmtNum(bajos),      color: 'border-orange-500',  text: 'text-orange-400' },
          { label: '🔵 Sobre máx.',  value: fmtNum(altos),      color: 'border-blue-500',    text: 'text-blue-400'   },
          { label: '⚪ Sin límites', value: fmtNum(sinLimites), color: 'border-zinc-700',    text: 'text-zinc-400'   },
        ].map(k => (
          <div key={k.label} className={`bg-zinc-950 border-t-2 ${k.color} rounded-xl p-3 text-center cursor-pointer hover:bg-zinc-900/50`}>
            <p className={`text-xl font-bold font-mono ${k.text}`}>{k.value}</p>
            <p className="text-[10px] text-zinc-400 mt-0.5">{k.label}</p>
          </div>
        ))}
      </div>

      {/* Filtros */}
      <form method="GET" className="bg-zinc-950 border border-zinc-800 rounded-xl p-4">
        <div className="grid grid-cols-4 gap-3 items-end">
          <div>
            <label className="text-[10px] text-zinc-400 uppercase tracking-widest block mb-1">Estado</label>
            <select name="estado" defaultValue={filtEstado}
              className="w-full px-3 py-2 bg-zinc-900 border border-zinc-700 rounded-lg text-sm text-white focus:outline-none focus:border-amber-500/50">
              <option value="">Todos los estados</option>
              <option value="CRITICO">🔴 Crítico (sin stock o bajo mínimo)</option>
              <option value="BAJO">🟠 Bajo mínimo / punto de reorden</option>
              <option value="NORMAL">🟢 Normal</option>
              <option value="ALTO">🔵 Sobre máximo</option>
              <option value="SIN_LIMITES">⚪ Sin límites definidos</option>
            </select>
          </div>
          <div>
            <label className="text-[10px] text-zinc-400 uppercase tracking-widest block mb-1">Línea</label>
            <select name="linea" defaultValue={filtLinea}
              className="w-full px-3 py-2 bg-zinc-900 border border-zinc-700 rounded-lg text-sm text-white focus:outline-none focus:border-amber-500/50">
              <option value="">Todas</option>
              {lineasUnicas.map(l => <option key={l} value={l}>{l}</option>)}
            </select>
          </div>
          <div>
            <label className="text-[10px] text-zinc-400 uppercase tracking-widest block mb-1">Referencia</label>
            <input name="ref" defaultValue={filtRef} placeholder="Buscar ref…"
              className="w-full px-3 py-2 bg-zinc-900 border border-zinc-700 rounded-lg text-sm text-white font-mono uppercase placeholder-zinc-600 focus:outline-none focus:border-amber-500/50" />
          </div>
          <div className="flex items-end gap-2">
            <button type="submit"
              className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-black text-sm font-bold rounded-lg transition-colors">
              Filtrar
            </button>
            {hayFiltros && (
              <Link href="/inventario/niveles"
                className="px-3 py-2 text-xs text-zinc-400 hover:text-zinc-300 border border-zinc-700 rounded-lg transition-colors">
                ✕
              </Link>
            )}
          </div>
        </div>
      </form>

      {/* Tabla */}
      {filas.length === 0 ? (
        <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-12 text-center">
          <p className="text-zinc-400">Sin productos para los filtros seleccionados</p>
        </div>
      ) : (
        <div className="bg-zinc-950 border border-zinc-800 rounded-xl overflow-hidden">
          <div className="px-5 py-3 border-b border-zinc-800 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">
              Productos
              <span className="ml-2 text-xs text-zinc-400 font-normal">{fmtNum(filas.length)} referencias</span>
            </h2>
            <div className="flex items-center gap-4 text-[10px] text-zinc-400">
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-red-400 inline-block" /> Mínimo</span>
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-orange-400 inline-block" /> Reorden</span>
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-blue-400 inline-block" /> Máximo</span>
            </div>
          </div>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-zinc-800 text-[10px] text-zinc-400 uppercase tracking-widest">
                <th className="px-4 py-2.5 text-left">Estado</th>
                <th className="px-4 py-2.5 text-left">Referencia</th>
                <th className="px-4 py-2.5 text-left">Descripción</th>
                <th className="px-4 py-2.5 text-right">Stock</th>
                <th className="px-4 py-2.5 text-right">Disp.</th>
                <th className="px-4 py-2.5 text-right">Mín</th>
                <th className="px-4 py-2.5 text-right">Reorden</th>
                <th className="px-4 py-2.5 text-right">Máx</th>
                <th className="px-4 py-2.5 text-right">Lead</th>
                <th className="px-4 py-2.5 text-left w-36">Nivel</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/50">
              {filas.map(f => {
                const s = SEMAFORO_STYLES[f.semaforo]
                return (
                  <tr key={f.referencia} className={`hover:bg-zinc-900/40 transition-colors ${s.row}`}>
                    <td className="px-4 py-2.5">
                      <span className={`text-[10px] px-2 py-0.5 rounded-full border font-semibold whitespace-nowrap ${s.badge}`}>
                        {s.label}
                      </span>
                    </td>
                    <td className="px-4 py-2.5">
                      <Link href={`/productos/${encodeURIComponent(f.referencia)}`}
                        className="font-mono text-xs font-semibold text-amber-400 hover:text-amber-300 transition-colors">
                        {f.referencia}
                      </Link>
                      {f.linea && <p className="text-[10px] text-zinc-400">{f.linea}</p>}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-zinc-400 max-w-[180px] truncate">
                      {f.descripcion ?? '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <span className={`font-semibold text-sm ${f.stock === 0 ? 'text-red-400' : 'text-white'}`}>
                        {fmtNum(f.stock)}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right text-sm text-zinc-400">
                      {fmtNum(f.disponible)}
                    </td>
                    <td className="px-4 py-2.5 text-right text-xs text-zinc-400">
                      {f.stock_min != null ? fmtNum(f.stock_min) : <span className="text-zinc-700">—</span>}
                    </td>
                    <td className="px-4 py-2.5 text-right text-xs text-orange-400 font-semibold">
                      {f.pto_reorden != null ? fmtNum(f.pto_reorden) : <span className="text-zinc-700">—</span>}
                    </td>
                    <td className="px-4 py-2.5 text-right text-xs text-zinc-400">
                      {f.stock_max != null ? fmtNum(f.stock_max) : <span className="text-zinc-700">—</span>}
                    </td>
                    <td className="px-4 py-2.5 text-right text-xs text-zinc-400">
                      {f.lead_time != null ? `${f.lead_time}d` : '—'}
                    </td>
                    <td className="px-4 py-2.5 w-36">
                      <div className="text-[10px] text-zinc-400 flex justify-between mb-0.5">
                        <span>{fmtNum(f.stock)}</span>
                        {f.stock_max != null && <span>{fmtNum(f.stock_max)}</span>}
                      </div>
                      <StockBar stock={f.stock} min={f.stock_min} max={f.stock_max} seg={f.stock_seg} />
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>

          {/* Leyenda */}
          <div className="px-5 py-3 border-t border-zinc-800 flex items-center gap-6 text-[10px] text-zinc-400">
            <span>Punto de reorden = Mín + Stock seguridad</span>
            <span>Lead time = días desde OC hasta recepción</span>
          </div>
        </div>
      )}

      {/* Nota: cómo actualizar los límites */}
      {sinLimites > 0 && (
        <div className="bg-zinc-950 border border-zinc-800/60 rounded-xl p-4 flex items-start gap-3">
          <span className="text-lg">⚙️</span>
          <div>
            <p className="text-xs font-semibold text-zinc-400">
              {fmtNum(sinLimites)} producto{sinLimites !== 1 ? 's' : ''} sin límites de stock definidos
            </p>
            <p className="text-xs text-zinc-400 mt-0.5">
              Actualiza los campos <code className="bg-zinc-900 px-1 rounded text-zinc-400">stock_min</code>,{' '}
              <code className="bg-zinc-900 px-1 rounded text-zinc-400">stock_max</code> y{' '}
              <code className="bg-zinc-900 px-1 rounded text-zinc-400">stock_seguridad</code> en el{' '}
              <Link href="/productos" className="text-amber-400 hover:text-amber-300">Maestro de Productos</Link>.
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
