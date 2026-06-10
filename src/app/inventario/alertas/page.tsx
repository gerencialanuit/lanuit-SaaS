import { supabase } from '@/lib/supabase'
import Link from 'next/link'

export const revalidate = 30

/* ── helpers ──────────────────────────────────────────────────────────────── */
const fmtNum = (n: number) => n.toLocaleString('es-CO')
const fmtCOP = (n: number) =>
  new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(n)

/* ── tipos de alerta ──────────────────────────────────────────────────────── */
type TipoAlerta = 'QUIEBRE' | 'BAJO_MIN' | 'BAJO_REORDEN' | 'SOBRE_MAX'

type Alerta = {
  tipo:          TipoAlerta
  referencia:    string
  descripcion:   string | null
  linea:         string | null
  marca:         string | null
  moneda:        string | null
  unidad_medida: string | null
  stock:         number
  disponible:    number
  stock_min:     number | null
  stock_max:     number | null
  stock_seg:     number | null
  pto_reorden:   number | null
  lead_time:     number | null
  costo:         number
  valor_faltante_cop: number  // costo de reponer hasta mínimo
}

const ALERTA_META: Record<TipoAlerta, { titulo: string; subtitulo: string; badge: string; prioridad: number; emoji: string }> = {
  'QUIEBRE':      { titulo: 'Quiebre de stock',        subtitulo: 'Stock = 0. No hay unidades disponibles',                  badge: 'bg-red-500/30 text-red-400 border border-red-500/40',        prioridad: 1, emoji: '🚨' },
  'BAJO_MIN':     { titulo: 'Bajo stock mínimo',       subtitulo: 'Stock actual por debajo del mínimo configurado',          badge: 'bg-orange-500/20 text-orange-400 border border-orange-500/30', prioridad: 2, emoji: '⚠️' },
  'BAJO_REORDEN': { titulo: 'En punto de reorden',     subtitulo: 'Stock en zona de reorden — generar OC pronto',           badge: 'bg-yellow-500/20 text-yellow-400 border border-yellow-500/30', prioridad: 3, emoji: '📋' },
  'SOBRE_MAX':    { titulo: 'Sobre stock máximo',       subtitulo: 'Stock excede el máximo — exceso de inventario',          badge: 'bg-blue-500/20 text-blue-400 border border-blue-500/30',       prioridad: 4, emoji: '🔵' },
}

const TRM = 4200

/* ── página ──────────────────────────────────────────────────────────────── */
export default async function AlertasStockPage({
  searchParams,
}: {
  searchParams: Promise<{ tipo?: string; linea?: string }>
}) {
  const sp        = await searchParams
  const filtTipo  = (sp.tipo  ?? '').trim()
  const filtLinea = (sp.linea ?? '').trim()

  /* ── fetch ────────────────────────────────────────────────────────────── */
  const { data: productos } = await supabase
    .from('productos')
    .select('referencia, descripcion, linea, marca, unidad_medida, moneda, costo_promedio, costo_unitario, stock_min, stock_max, stock_seguridad, lead_time_dias')
    .eq('activo', true)

  const { data: stocks } = await supabase
    .from('inventario_resumen')
    .select('referencia, cantidad_total, cantidad_disponible')

  const stockMap: Record<string, { total: number; disponible: number }> = {}
  for (const s of stocks ?? []) {
    stockMap[s.referencia] = { total: Number(s.cantidad_total ?? 0), disponible: Number(s.cantidad_disponible ?? 0) }
  }

  /* ── detectar alertas ────────────────────────────────────────────────── */
  const alertas: Alerta[] = []

  for (const p of productos ?? []) {
    const s          = stockMap[p.referencia] ?? { total: 0, disponible: 0 }
    const stock      = s.total
    const disp       = s.disponible
    const min        = p.stock_min       != null ? Number(p.stock_min)       : null
    const max        = p.stock_max       != null ? Number(p.stock_max)       : null
    const seg        = p.stock_seguridad != null ? Number(p.stock_seguridad) : null
    const lead       = p.lead_time_dias  != null ? Number(p.lead_time_dias)  : null
    const ptoReorden = min != null ? min + (seg ?? 0) : null
    const costo      = Number(p.costo_promedio ?? p.costo_unitario ?? 0)
    const moneda     = p.moneda ?? 'COP'
    const factorCOP  = moneda === 'USD' ? TRM : 1

    const base: Omit<Alerta, 'tipo' | 'valor_faltante_cop'> = {
      referencia: p.referencia, descripcion: p.descripcion, linea: p.linea,
      marca: p.marca, moneda, unidad_medida: p.unidad_medida,
      stock, disponible: disp, stock_min: min, stock_max: max,
      stock_seg: seg, pto_reorden: ptoReorden, lead_time: lead, costo,
    }

    // QUIEBRE: sin stock
    if (stock <= 0) {
      const faltante = min ?? 1
      alertas.push({ ...base, tipo: 'QUIEBRE', valor_faltante_cop: faltante * costo * factorCOP })
      continue
    }

    // BAJO_MIN: con stock pero bajo el mínimo
    if (min != null && stock < min) {
      alertas.push({ ...base, tipo: 'BAJO_MIN', valor_faltante_cop: (min - stock) * costo * factorCOP })
      continue
    }

    // BAJO_REORDEN: en zona de reorden (entre mínimo y punto de reorden)
    if (ptoReorden != null && stock <= ptoReorden && (min == null || stock >= min)) {
      alertas.push({ ...base, tipo: 'BAJO_REORDEN', valor_faltante_cop: (ptoReorden - stock + (min ?? 0)) * costo * factorCOP })
      continue
    }

    // SOBRE_MAX: por encima del máximo
    if (max != null && stock > max) {
      alertas.push({ ...base, tipo: 'SOBRE_MAX', valor_faltante_cop: 0 })
    }
  }

  // Ordenar por prioridad (quiebre primero)
  alertas.sort((a, b) => ALERTA_META[a.tipo].prioridad - ALERTA_META[b.tipo].prioridad)

  /* ── filtros ────────────────────────────────────────────────────────────── */
  let filtradas = alertas
  if (filtTipo)  filtradas = filtradas.filter(a => a.tipo  === filtTipo)
  if (filtLinea) filtradas = filtradas.filter(a => a.linea === filtLinea)

  /* ── KPIs ─────────────────────────────────────────────────────────────── */
  const quiebres  = alertas.filter(a => a.tipo === 'QUIEBRE').length
  const bajosMin  = alertas.filter(a => a.tipo === 'BAJO_MIN').length
  const reorden   = alertas.filter(a => a.tipo === 'BAJO_REORDEN').length
  const sobreMx   = alertas.filter(a => a.tipo === 'SOBRE_MAX').length
  const totalAlerts = alertas.length
  const valorExpuesto = alertas
    .filter(a => a.tipo !== 'SOBRE_MAX')
    .reduce((acc, a) => acc + a.valor_faltante_cop, 0)

  /* ── líneas para filtro ─────────────────────────────────────────────────── */
  const { data: lineasRaw } = await supabase
    .from('productos')
    .select('linea')
    .eq('activo', true)
    .not('linea', 'is', null)
  const lineasUnicas = [...new Set((lineasRaw ?? []).map(p => p.linea))].sort() as string[]

  const hayFiltros = !!(filtTipo || filtLinea)

  /* ── render ──────────────────────────────────────────────────────────────── */
  return (
    <div className="space-y-6">

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">Alertas de Stock</h1>
          <p className="text-zinc-400 text-sm mt-0.5">
            Monitoreo automático de quiebres, niveles bajos y excesos de inventario
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/inventario/niveles"
            className="text-xs text-zinc-400 hover:text-amber-400 border border-zinc-800 px-3 py-1.5 rounded-lg transition-colors">
            📉 Niveles
          </Link>
          <Link href="/inventario"
            className="text-xs text-zinc-400 hover:text-zinc-300 border border-zinc-800 px-3 py-1.5 rounded-lg transition-colors">
            ← Inventario
          </Link>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-5 gap-3">
        <div className={`rounded-xl border-t-2 p-4 ${totalAlerts > 0 ? 'bg-zinc-950 border-red-500' : 'bg-zinc-950 border-green-500'}`}>
          <p className={`text-2xl font-bold font-mono ${totalAlerts > 0 ? 'text-white' : 'text-green-400'}`}>
            {totalAlerts > 0 ? fmtNum(totalAlerts) : '✓'}
          </p>
          <p className="text-xs text-zinc-400 mt-1">Total alertas activas</p>
        </div>
        <div className="bg-zinc-950 border-t-2 border-red-500 rounded-xl p-4">
          <p className={`text-2xl font-bold font-mono ${quiebres > 0 ? 'text-red-400' : 'text-zinc-400'}`}>
            {fmtNum(quiebres)}
          </p>
          <p className="text-xs text-zinc-400 mt-1">🚨 Quiebres de stock</p>
        </div>
        <div className="bg-zinc-950 border-t-2 border-orange-500 rounded-xl p-4">
          <p className={`text-2xl font-bold font-mono ${bajosMin > 0 ? 'text-orange-400' : 'text-zinc-400'}`}>
            {fmtNum(bajosMin)}
          </p>
          <p className="text-xs text-zinc-400 mt-1">⚠️ Bajo mínimo</p>
        </div>
        <div className="bg-zinc-950 border-t-2 border-yellow-500 rounded-xl p-4">
          <p className={`text-2xl font-bold font-mono ${reorden > 0 ? 'text-yellow-400' : 'text-zinc-400'}`}>
            {fmtNum(reorden)}
          </p>
          <p className="text-xs text-zinc-400 mt-1">📋 En punto reorden</p>
        </div>
        <div className="bg-zinc-950 border-t-2 border-amber-500 rounded-xl p-4">
          <p className="text-2xl font-bold font-mono text-amber-400">{fmtCOP(valorExpuesto)}</p>
          <p className="text-xs text-zinc-400 mt-1">Inversión para reponer</p>
        </div>
      </div>

      {/* Sin alertas */}
      {totalAlerts === 0 && (
        <div className="bg-zinc-950 border border-green-500/20 rounded-2xl p-16 text-center">
          <p className="text-4xl mb-3">✅</p>
          <p className="text-green-400 font-semibold text-lg">Todo el inventario está en niveles normales</p>
          <p className="text-zinc-400 text-sm mt-1">No hay quiebres ni alertas activas en este momento</p>
        </div>
      )}

      {/* Filtros (solo si hay alertas) */}
      {totalAlerts > 0 && (
        <form method="GET" className="bg-zinc-950 border border-zinc-800 rounded-xl p-4">
          <div className="grid grid-cols-3 gap-3 items-end">
            <div>
              <label className="text-[10px] text-zinc-400 uppercase tracking-widest block mb-1">Tipo de alerta</label>
              <select name="tipo" defaultValue={filtTipo}
                className="w-full px-3 py-2 bg-zinc-900 border border-zinc-700 rounded-lg text-sm text-white focus:outline-none focus:border-amber-500/50">
                <option value="">Todos los tipos</option>
                <option value="QUIEBRE">🚨 Quiebre de stock</option>
                <option value="BAJO_MIN">⚠️ Bajo stock mínimo</option>
                <option value="BAJO_REORDEN">📋 En punto de reorden</option>
                <option value="SOBRE_MAX">🔵 Sobre stock máximo</option>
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
            <div className="flex items-end gap-2">
              <button type="submit"
                className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-black text-sm font-bold rounded-lg transition-colors">
                Filtrar
              </button>
              {hayFiltros && (
                <Link href="/inventario/alertas"
                  className="px-3 py-2 text-xs text-zinc-400 hover:text-zinc-300 border border-zinc-700 rounded-lg transition-colors">
                  ✕
                </Link>
              )}
            </div>
          </div>
        </form>
      )}

      {/* Grupos de alertas */}
      {totalAlerts > 0 && (
        <div className="space-y-4">
          {(['QUIEBRE', 'BAJO_MIN', 'BAJO_REORDEN', 'SOBRE_MAX'] as TipoAlerta[]).map(tipo => {
            const grupo = filtradas.filter(a => a.tipo === tipo)
            if (grupo.length === 0) return null
            const meta  = ALERTA_META[tipo]

            return (
              <div key={tipo} className="bg-zinc-950 border border-zinc-800 rounded-xl overflow-hidden">
                {/* Cabecera del grupo */}
                <div className="px-5 py-3 border-b border-zinc-800 flex items-center justify-between bg-zinc-900/40">
                  <div className="flex items-center gap-3">
                    <span className="text-xl">{meta.emoji}</span>
                    <div>
                      <p className="text-sm font-semibold text-white">{meta.titulo}</p>
                      <p className="text-[10px] text-zinc-400">{meta.subtitulo}</p>
                    </div>
                    <span className={`px-2 py-0.5 rounded-full text-xs font-bold border ${meta.badge}`}>
                      {grupo.length}
                    </span>
                  </div>
                  {tipo !== 'SOBRE_MAX' && (
                    <div className="text-right">
                      <p className="text-xs text-zinc-400">Inversión para reponer</p>
                      <p className="text-sm font-semibold font-mono text-amber-400">
                        {fmtCOP(grupo.reduce((acc, a) => acc + a.valor_faltante_cop, 0))}
                      </p>
                    </div>
                  )}
                </div>

                {/* Tabla del grupo */}
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-zinc-800/60 text-[10px] text-zinc-400 uppercase tracking-widest">
                      <th className="px-4 py-2 text-left">Referencia</th>
                      <th className="px-4 py-2 text-left">Descripción</th>
                      <th className="px-4 py-2 text-right">Stock</th>
                      <th className="px-4 py-2 text-right">Disponible</th>
                      <th className="px-4 py-2 text-right">Mínimo</th>
                      <th className="px-4 py-2 text-right">Pto. Reorden</th>
                      <th className="px-4 py-2 text-right">Máximo</th>
                      {tipo !== 'SOBRE_MAX' && <th className="px-4 py-2 text-right">Invertir</th>}
                      <th className="px-4 py-2 text-left">Acción</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/40">
                    {grupo.map(a => (
                      <tr key={a.referencia} className="hover:bg-zinc-900/40 transition-colors">
                        <td className="px-4 py-2.5">
                          <Link href={`/productos/${encodeURIComponent(a.referencia)}`}
                            className="font-mono text-xs font-semibold text-amber-400 hover:text-amber-300">
                            {a.referencia}
                          </Link>
                          {a.linea && <p className="text-[10px] text-zinc-400 mt-0.5">{a.linea}</p>}
                        </td>
                        <td className="px-4 py-2.5 text-xs text-zinc-400 max-w-[180px] truncate">
                          {a.descripcion ?? '—'}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <span className={`font-bold text-sm ${a.stock === 0 ? 'text-red-400' : a.tipo === 'BAJO_MIN' ? 'text-orange-400' : 'text-white'}`}>
                            {fmtNum(a.stock)}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-right text-sm text-zinc-400">
                          {fmtNum(a.disponible)}
                        </td>
                        <td className="px-4 py-2.5 text-right text-xs text-zinc-400">
                          {a.stock_min != null ? fmtNum(a.stock_min) : '—'}
                        </td>
                        <td className="px-4 py-2.5 text-right text-xs text-orange-400">
                          {a.pto_reorden != null ? fmtNum(a.pto_reorden) : '—'}
                        </td>
                        <td className="px-4 py-2.5 text-right text-xs text-zinc-400">
                          {a.stock_max != null ? fmtNum(a.stock_max) : '—'}
                        </td>
                        {tipo !== 'SOBRE_MAX' && (
                          <td className="px-4 py-2.5 text-right font-mono text-xs text-amber-400">
                            {a.valor_faltante_cop > 0 ? fmtCOP(a.valor_faltante_cop) : '—'}
                          </td>
                        )}
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-1.5">
                            <Link href={`/inventario/kardex?ref=${encodeURIComponent(a.referencia)}`}
                              className="text-[10px] px-2 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-400 hover:text-white transition-colors">
                              Kardex
                            </Link>
                            {(tipo === 'QUIEBRE' || tipo === 'BAJO_MIN' || tipo === 'BAJO_REORDEN') && (
                              <Link href={`/compras?ref=${encodeURIComponent(a.referencia)}`}
                                className="text-[10px] px-2 py-0.5 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-400 transition-colors">
                                + OC
                              </Link>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
