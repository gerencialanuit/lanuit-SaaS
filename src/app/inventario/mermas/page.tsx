import { supabase } from '@/lib/supabase'
import Link from 'next/link'

export const revalidate = 60

const fmtCOP   = (v: number) =>
  new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(v)
const fmtNum   = (v: number) => v.toLocaleString('es-CO', { maximumFractionDigits: 2 })
const fmtFecha = (iso: string) =>
  new Date(iso).toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' })

export default async function MermasPage({
  searchParams,
}: {
  searchParams: Promise<{ periodo?: string; motivo?: string }>
}) {
  const sp         = await searchParams
  const filtPeriodo = sp.periodo ?? ''  // 'YYYY-MM'
  const filtMotivo  = (sp.motivo  ?? '').trim()

  // Ajustes negativos aprobados = mermas
  let q = supabase
    .from('ajustes_inventario')
    .select('id, numero_ajuste, referencia, descripcion, cantidad, motivo, observaciones, aprobado_por, created_at')
    .eq('tipo',   'NEGATIVO')
    .eq('estado', 'Aprobado')
    .order('created_at', { ascending: false })
    .limit(500)

  if (filtMotivo) q = q.ilike('motivo', `%${filtMotivo}%`)

  const { data: ajustesRaw } = await q

  // Filtrar por período si aplica
  const ajustes = (ajustesRaw ?? []).filter((a: any) => {
    if (!filtPeriodo) return true
    return a.created_at.startsWith(filtPeriodo)
  })

  // Enriquecer con costo para calcular valor
  const refs = [...new Set(ajustes.map((a: any) => a.referencia as string))]
  const costoMap: Record<string, number> = {}
  if (refs.length > 0) {
    const { data: prods } = await supabase
      .from('productos')
      .select('referencia, costo_promedio_cop, costo_unitario')
      .in('referencia', refs)
    ;(prods ?? []).forEach((p: any) => {
      costoMap[p.referencia] = Number(p.costo_promedio_cop ?? p.costo_unitario ?? 0)
    })
  }

  const ajustesConValor = ajustes.map((a: any) => ({
    ...a,
    cantidad:      Number(a.cantidad),
    valor_perdido: Number(a.cantidad) * (costoMap[a.referencia] ?? 0),
  }))

  // KPIs globales
  const totalUnidades   = ajustesConValor.reduce((s, a) => s + a.cantidad,      0)
  const totalValor      = ajustesConValor.reduce((s, a) => s + a.valor_perdido, 0)

  // Agrupar por motivo
  const motivoMap: Record<string, { count: number; unidades: number; valor: number }> = {}
  for (const a of ajustesConValor) {
    const m = a.motivo ?? 'Sin motivo'
    if (!motivoMap[m]) motivoMap[m] = { count: 0, unidades: 0, valor: 0 }
    motivoMap[m].count    += 1
    motivoMap[m].unidades += a.cantidad
    motivoMap[m].valor    += a.valor_perdido
  }
  const topMotivos = Object.entries(motivoMap)
    .sort((a, b) => b[1].valor - a[1].valor)

  // Períodos disponibles para filtro
  const periodosDisp = [...new Set(
    (ajustesRaw ?? []).map((a: any) => a.created_at.slice(0, 7))
  )].sort().reverse().slice(0, 12)

  // Este mes
  const hoy       = new Date()
  const esteMes   = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}`
  const mermasEsteMes = (ajustesRaw ?? []).filter((a: any) => a.created_at.startsWith(esteMes))
  const valorEsteMes  = mermasEsteMes.reduce((s: number, a: any) => {
    return s + Number(a.cantidad) * (costoMap[a.referencia] ?? 0)
  }, 0)

  // Motivos disponibles
  const motivos = [...new Set((ajustesRaw ?? []).map((a: any) => a.motivo ?? '').filter(Boolean))].sort()

  return (
    <div className="space-y-6">

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Reporte de Mermas</h1>
          <p className="text-zinc-400 text-sm mt-0.5">
            Análisis de ajustes negativos por período, motivo y causa raíz
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/inventario/ajustes"
            className="text-xs text-zinc-400 hover:text-zinc-300 border border-zinc-800 px-3 py-1.5 rounded-lg transition-colors">
            Ver ajustes
          </Link>
          <Link href="/inventario"
            className="text-xs text-zinc-400 hover:text-zinc-300 border border-zinc-800 px-3 py-1.5 rounded-lg transition-colors">
            ← Inventario
          </Link>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-4 gap-4">
        <div className="bg-zinc-950 border-t-2 border-red-500 rounded-xl p-4">
          <p className="text-2xl font-bold font-mono text-red-400">{fmtCOP(totalValor)}</p>
          <p className="text-xs text-zinc-400 mt-1">Valor total perdido{filtPeriodo ? ` (${filtPeriodo})` : ''}</p>
        </div>
        <div className="bg-zinc-950 border-t-2 border-zinc-700 rounded-xl p-4">
          <p className="text-2xl font-bold font-mono text-white">{fmtNum(totalUnidades)}</p>
          <p className="text-xs text-zinc-400 mt-1">Unidades perdidas</p>
        </div>
        <div className="bg-zinc-950 border-t-2 border-zinc-700 rounded-xl p-4">
          <p className="text-2xl font-bold font-mono text-white">{ajustes.length}</p>
          <p className="text-xs text-zinc-400 mt-1">Ajustes de merma</p>
        </div>
        <div className={`bg-zinc-950 border-t-2 rounded-xl p-4 ${!filtPeriodo ? '' : 'opacity-50'}`} title={filtPeriodo ? 'Filtrar por mes actual para ver este KPI' : ''}>
          <p className="text-2xl font-bold font-mono text-amber-400">{fmtCOP(valorEsteMes)}</p>
          <p className="text-xs text-zinc-400 mt-1">Este mes ({esteMes})</p>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-6">

        {/* ── Tabla de mermas ── */}
        <div className="col-span-2 space-y-4">

          {/* Filtros */}
          <form method="GET" className="bg-zinc-950 border border-zinc-800 rounded-xl p-4">
            <div className="grid grid-cols-3 gap-3 items-end">
              <div>
                <label className="text-[10px] text-zinc-400 uppercase tracking-widest block mb-1">Período</label>
                <select name="periodo" defaultValue={filtPeriodo}
                  className="w-full px-3 py-2 bg-zinc-900 border border-zinc-700 rounded-lg text-sm text-white focus:outline-none focus:border-amber-500">
                  <option value="">Todos los períodos</option>
                  {periodosDisp.map(p => <option key={p} value={p}>{p}</option>)}
                </select>
              </div>
              <div>
                <label className="text-[10px] text-zinc-400 uppercase tracking-widest block mb-1">Motivo</label>
                <select name="motivo" defaultValue={filtMotivo}
                  className="w-full px-3 py-2 bg-zinc-900 border border-zinc-700 rounded-lg text-sm text-white focus:outline-none focus:border-amber-500">
                  <option value="">Todos los motivos</option>
                  {motivos.map(m => <option key={m} value={m}>{m}</option>)}
                </select>
              </div>
              <div className="flex gap-2 items-end">
                <button type="submit"
                  className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-black text-sm font-bold rounded-lg transition-colors">
                  Filtrar
                </button>
                {(filtPeriodo || filtMotivo) && (
                  <Link href="/inventario/mermas"
                    className="px-3 py-2 text-xs text-zinc-400 hover:text-zinc-300 border border-zinc-700 rounded-lg transition-colors">
                    ✕
                  </Link>
                )}
              </div>
            </div>
          </form>

          {ajustes.length === 0 ? (
            <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-12 text-center">
              <p className="text-zinc-500 text-sm">No hay mermas registradas{filtPeriodo || filtMotivo ? ' para los filtros aplicados' : ''}</p>
            </div>
          ) : (
            <div className="bg-zinc-950 border border-zinc-800 rounded-2xl overflow-hidden">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-zinc-500 uppercase tracking-wider border-b border-zinc-800 bg-zinc-900/40">
                    <th className="text-left px-4 py-3">Número</th>
                    <th className="text-left px-4 py-3">Referencia</th>
                    <th className="text-right px-4 py-3">Cantidad</th>
                    <th className="text-right px-4 py-3">Valor perdido</th>
                    <th className="text-left px-4 py-3">Motivo</th>
                    <th className="text-left px-4 py-3">Fecha</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/50">
                  {ajustesConValor.map((a: any) => (
                    <tr key={a.id} className="hover:bg-zinc-900/40 transition-colors">
                      <td className="px-4 py-2.5 font-mono text-zinc-400 text-[11px]">{a.numero_ajuste}</td>
                      <td className="px-4 py-2.5 font-mono text-amber-400 font-bold">{a.referencia}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-red-400 tabular-nums">−{fmtNum(a.cantidad)}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-zinc-300 tabular-nums">
                        {a.valor_perdido > 0 ? fmtCOP(a.valor_perdido) : '—'}
                      </td>
                      <td className="px-4 py-2.5 text-zinc-400">{a.motivo ?? '—'}</td>
                      <td className="px-4 py-2.5 text-zinc-500">{fmtFecha(a.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* ── Panel: Top motivos ── */}
        <div className="space-y-4">
          <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-5">
            <h3 className="text-sm font-semibold text-white mb-4">Causa raíz — top motivos</h3>
            {topMotivos.length === 0 ? (
              <p className="text-zinc-600 text-xs">Sin datos</p>
            ) : (
              <div className="space-y-3">
                {topMotivos.map(([motivo, data]) => {
                  const pct = totalValor > 0 ? (data.valor / totalValor) * 100 : 0
                  return (
                    <div key={motivo}>
                      <div className="flex items-center justify-between mb-1">
                        <p className="text-xs text-zinc-300 truncate max-w-[140px]" title={motivo}>{motivo}</p>
                        <p className="text-xs font-mono text-red-400 ml-2">{fmtCOP(data.valor)}</p>
                      </div>
                      <div className="h-1.5 bg-zinc-800 rounded-full overflow-hidden">
                        <div className="h-full bg-red-500/60 rounded-full" style={{ width: `${pct}%` }} />
                      </div>
                      <p className="text-[10px] text-zinc-600 mt-0.5">{data.count} ajuste{data.count !== 1 ? 's' : ''} · {fmtNum(data.unidades)} unid.</p>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
