import { supabase } from '@/lib/supabase'
import Link from 'next/link'

export const revalidate = 300

const fmtFecha = (iso: string) =>
  new Date(iso).toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' })

function IraBadge({ ira }: { ira: number }) {
  const color = ira >= 98 ? 'text-green-400' : ira >= 95 ? 'text-emerald-400' : ira >= 85 ? 'text-amber-400' : 'text-red-400'
  const label = ira >= 98 ? 'Excelente' : ira >= 95 ? 'Bueno' : ira >= 85 ? 'Regular' : 'Crítico'
  return (
    <div className="flex items-center gap-2">
      <span className={`text-lg font-black font-mono tabular-nums ${color}`}>{ira}%</span>
      <span className={`text-[9px] font-bold ${color} opacity-70`}>{label}</span>
    </div>
  )
}

export default async function ReporteIRAPage() {
  // Todos los conteos reconciliados
  const { data: conteosRaw } = await supabase
    .from('conteos_inventario')
    .select('id, numero_conteo, ciclo, clasificacion_abc, fecha_programada, total_referencias, es_inventario_anual')
    .eq('estado', 'Reconciliado')
    .order('fecha_programada', { ascending: false })
    .limit(100)

  if (!conteosRaw || conteosRaw.length === 0) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-white">Reporte IRA</h1>
            <p className="text-zinc-400 text-sm mt-0.5">Inventory Record Accuracy por ciclo y clase ABC</p>
          </div>
          <Link href="/inventario" className="text-xs text-zinc-400 hover:text-zinc-300 border border-zinc-800 px-3 py-1.5 rounded-lg transition-colors">← Inventario</Link>
        </div>
        <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-16 text-center">
          <p className="text-4xl mb-3">📊</p>
          <p className="text-zinc-400 text-sm">No hay conteos reconciliados aún</p>
          <p className="text-zinc-600 text-xs mt-1">El IRA se calcula a partir de conteos físicos completados</p>
          <Link href="/inventario/conteos" className="inline-block mt-4 text-xs text-amber-400 hover:text-amber-300 transition-colors">
            Ir a Conteos Cíclicos →
          </Link>
        </div>
      </div>
    )
  }

  // Calcular IRA para cada conteo
  type ConteoIRA = {
    id: string; numero_conteo: string; ciclo: string | null
    clasificacion_abc: string; fecha_programada: string
    total_referencias: number; contadas: number
    sin_diferencia: number; con_diferencia: number; ira: number
    es_anual: boolean
  }

  const conteos: ConteoIRA[] = await Promise.all(
    conteosRaw.map(async (c: any) => {
      const { data: lineas } = await supabase
        .from('conteos_detalle')
        .select('diferencia')
        .eq('conteo_id', c.id)

      const total       = lineas?.length ?? 0
      const sinDif      = (lineas ?? []).filter(l => Number(l.diferencia ?? 0) === 0).length
      const conDif      = total - sinDif
      const ira         = total > 0 ? Math.round((sinDif / total) * 100) : 0

      return {
        id:                c.id,
        numero_conteo:     c.numero_conteo,
        ciclo:             c.ciclo,
        clasificacion_abc: c.clasificacion_abc,
        fecha_programada:  c.fecha_programada,
        total_referencias: c.total_referencias,
        contadas:          total,
        sin_diferencia:    sinDif,
        con_diferencia:    conDif,
        ira,
        es_anual:          c.es_inventario_anual ?? false,
      }
    })
  )

  // IRA global
  const totalRefs  = conteos.reduce((s, c) => s + c.contadas, 0)
  const totalSinDif = conteos.reduce((s, c) => s + c.sin_diferencia, 0)
  const iraGlobal  = totalRefs > 0 ? Math.round((totalSinDif / totalRefs) * 100) : 0

  // IRA por clase ABC
  const clases = ['A', 'B', 'C', 'Todos'] as const
  const iraPorClase = clases.map(clase => {
    const cs = conteos.filter(c => c.clasificacion_abc === clase)
    const refs = cs.reduce((s, c) => s + c.contadas, 0)
    const ok   = cs.reduce((s, c) => s + c.sin_diferencia, 0)
    return { clase, ira: refs > 0 ? Math.round((ok / refs) * 100) : null, conteos: cs.length }
  }).filter(r => r.conteos > 0)

  // IRA por ciclo
  const ciclos = [...new Set(conteos.map(c => c.ciclo ?? 'Spot'))]
  const iraPorCiclo = ciclos.map(ciclo => {
    const cs = conteos.filter(c => (c.ciclo ?? 'Spot') === ciclo)
    const refs = cs.reduce((s, c) => s + c.contadas, 0)
    const ok   = cs.reduce((s, c) => s + c.sin_diferencia, 0)
    return { ciclo, ira: refs > 0 ? Math.round((ok / refs) * 100) : null, conteos: cs.length }
  })

  return (
    <div className="space-y-6">

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Reporte IRA</h1>
          <p className="text-zinc-400 text-sm mt-0.5">
            Inventory Record Accuracy — exactitud de registros por ciclo y clase ABC
          </p>
        </div>
        <Link href="/inventario" className="text-xs text-zinc-400 hover:text-zinc-300 border border-zinc-800 px-3 py-1.5 rounded-lg transition-colors">
          ← Inventario
        </Link>
      </div>

      {/* KPI global */}
      <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-6">
        <div className="grid grid-cols-4 gap-6">
          <div className="col-span-1 flex flex-col items-center justify-center border-r border-zinc-800">
            <p className={`text-5xl font-black font-mono tabular-nums ${
              iraGlobal >= 98 ? 'text-green-400' : iraGlobal >= 95 ? 'text-emerald-400' : iraGlobal >= 85 ? 'text-amber-400' : 'text-red-400'
            }`}>{iraGlobal}%</p>
            <p className="text-zinc-500 text-xs mt-1">IRA Global</p>
            <p className="text-zinc-600 text-[10px] mt-0.5">{conteos.length} conteos</p>
          </div>
          <div className="col-span-3 grid grid-cols-3 gap-4">
            <div>
              <p className="text-[10px] text-zinc-500 uppercase tracking-widest mb-2">Por clase ABC</p>
              <div className="space-y-2">
                {iraPorClase.map(r => (
                  <div key={r.clase} className="flex items-center justify-between">
                    <span className={`text-xs font-bold ${
                      r.clase === 'A' ? 'text-green-400' : r.clase === 'B' ? 'text-amber-400' : r.clase === 'C' ? 'text-zinc-400' : 'text-zinc-300'
                    }`}>Clase {r.clase}</span>
                    <span className={`text-sm font-black tabular-nums ${
                      r.ira !== null ? (r.ira >= 95 ? 'text-green-400' : r.ira >= 85 ? 'text-amber-400' : 'text-red-400') : 'text-zinc-600'
                    }`}>{r.ira !== null ? `${r.ira}%` : '—'}</span>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <p className="text-[10px] text-zinc-500 uppercase tracking-widest mb-2">Por ciclo</p>
              <div className="space-y-2">
                {iraPorCiclo.map(r => (
                  <div key={r.ciclo} className="flex items-center justify-between">
                    <span className="text-xs text-zinc-300">{r.ciclo}</span>
                    <span className={`text-sm font-black tabular-nums ${
                      r.ira !== null ? (r.ira >= 95 ? 'text-green-400' : r.ira >= 85 ? 'text-amber-400' : 'text-red-400') : 'text-zinc-600'
                    }`}>{r.ira !== null ? `${r.ira}%` : '—'}</span>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <p className="text-[10px] text-zinc-500 uppercase tracking-widest mb-2">Benchmark</p>
              <div className="space-y-1.5">
                {[
                  { label: '≥ 98%', desc: 'Clase mundial', color: 'text-green-400' },
                  { label: '95–97%', desc: 'Operativo normal', color: 'text-emerald-400' },
                  { label: '85–94%', desc: 'Revisar procesos', color: 'text-amber-400' },
                  { label: '< 85%', desc: 'Crítico', color: 'text-red-400' },
                ].map(b => (
                  <div key={b.label} className="flex items-center gap-2">
                    <span className={`text-[10px] font-bold ${b.color} w-14`}>{b.label}</span>
                    <span className="text-[10px] text-zinc-500">{b.desc}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Tabla detalle */}
      <div className="bg-zinc-950 border border-zinc-800 rounded-2xl overflow-hidden">
        <div className="px-5 py-3 border-b border-zinc-800">
          <h2 className="text-sm font-semibold text-white">
            Detalle por conteo
            <span className="ml-2 text-xs text-zinc-400 font-normal">{conteos.length} reconciliados</span>
          </h2>
        </div>
        <table className="w-full text-xs">
          <thead>
            <tr className="text-zinc-500 uppercase tracking-wider border-b border-zinc-800 bg-zinc-900/40">
              <th className="text-left px-4 py-3">Conteo</th>
              <th className="text-center px-3 py-3">Ciclo</th>
              <th className="text-center px-3 py-3">ABC</th>
              <th className="text-right px-4 py-3">Referencias</th>
              <th className="text-right px-4 py-3">Sin dif.</th>
              <th className="text-right px-4 py-3">Con dif.</th>
              <th className="text-center px-4 py-3">IRA</th>
              <th className="text-left px-4 py-3">Fecha</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800/50">
            {conteos.map(c => (
              <tr key={c.id} className="hover:bg-zinc-900/40 transition-colors">
                <td className="px-4 py-2.5">
                  <p className="font-mono text-amber-400 font-bold text-[11px]">{c.numero_conteo}</p>
                  {c.es_anual && <span className="text-[9px] text-purple-400 font-bold">ANUAL</span>}
                </td>
                <td className="px-3 py-2.5 text-center text-zinc-400">{c.ciclo ?? 'Spot'}</td>
                <td className="px-3 py-2.5 text-center">
                  <span className={`font-black text-sm ${
                    c.clasificacion_abc === 'A' ? 'text-green-400' :
                    c.clasificacion_abc === 'B' ? 'text-amber-400' :
                    c.clasificacion_abc === 'C' ? 'text-zinc-400' : 'text-zinc-300'
                  }`}>{c.clasificacion_abc}</span>
                </td>
                <td className="px-4 py-2.5 text-right font-mono text-zinc-300 tabular-nums">{c.contadas}</td>
                <td className="px-4 py-2.5 text-right font-mono text-green-400 tabular-nums">{c.sin_diferencia}</td>
                <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                  <span className={c.con_diferencia > 0 ? 'text-red-400' : 'text-zinc-600'}>{c.con_diferencia}</span>
                </td>
                <td className="px-4 py-2.5 text-center">
                  <IraBadge ira={c.ira} />
                </td>
                <td className="px-4 py-2.5 text-zinc-400">{fmtFecha(c.fecha_programada)}</td>
                <td className="px-4 py-2.5 text-right">
                  <Link href={`/inventario/conteos/${c.id}`}
                    className="text-[10px] text-zinc-500 hover:text-amber-400 transition-colors">Ver →</Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
