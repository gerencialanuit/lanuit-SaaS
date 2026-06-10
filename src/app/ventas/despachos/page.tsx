import { supabase } from '@/lib/supabase'
import Link from 'next/link'

export const revalidate = 30

const ESTADO_STYLES: Record<string, string> = {
  'Preparando': 'bg-yellow-500/20 text-yellow-400 border border-yellow-500/30',
  'Despachado': 'bg-blue-500/20   text-blue-400   border border-blue-500/30',
  'Entregado':  'bg-green-500/20  text-green-400  border border-green-500/30',
  'Cancelado':  'bg-red-500/20    text-red-400    border border-red-500/30',
}

const fmtFecha = (iso: string | null) => {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' })
}

export default async function DespachoListPage() {
  // Despachos con datos del FSM
  const { data: despachos } = await supabase
    .from('despachos')
    .select('id, numero_despacho, pedido_id, estado, fecha_despacho, fecha_entrega_real, transportador, numero_guia, recibido_por, created_at')
    .order('created_at', { ascending: false })

  // Enriquecer con datos del FSM
  const pedidoIds = [...new Set((despachos ?? []).map(d => d.pedido_id))]
  let pedidoMap: Record<string, { numero_fsm: string; nombre_proyecto: string; fecha_planeada_entrega: string | null }> = {}
  if (pedidoIds.length > 0) {
    const { data: pedidos } = await supabase
      .from('pedidos')
      .select('id, numero_fsm, nombre_proyecto, fecha_planeada_entrega')
      .in('id', pedidoIds)
    ;(pedidos ?? []).forEach((p: any) => {
      pedidoMap[p.id] = { numero_fsm: p.numero_fsm, nombre_proyecto: p.nombre_proyecto, fecha_planeada_entrega: p.fecha_planeada_entrega ?? null }
    })
  }

  // Contar líneas por despacho
  const despIds = (despachos ?? []).map(d => d.id)
  let lineasMap: Record<string, number> = {}
  if (despIds.length > 0) {
    const { data: lineas } = await supabase
      .from('despachos_detalle')
      .select('despacho_id')
      .in('despacho_id', despIds)
    ;(lineas ?? []).forEach((l: any) => {
      lineasMap[l.despacho_id] = (lineasMap[l.despacho_id] ?? 0) + 1
    })
  }

  const total       = (despachos ?? []).length
  const preparando  = (despachos ?? []).filter(d => d.estado === 'Preparando').length
  const despachados = (despachos ?? []).filter(d => d.estado === 'Despachado').length
  const entregados  = (despachos ?? []).filter(d => d.estado === 'Entregado').length

  // ── KPIs de rendimiento logístico ──────────────────────────────────────────
  const hoy = new Date()
  const mesActual = hoy.getMonth()
  const anioActual = hoy.getFullYear()

  // Despachos creados en el mes actual
  const despachosMes = (despachos ?? []).filter(d => {
    const f = new Date(d.created_at)
    return f.getMonth() === mesActual && f.getFullYear() === anioActual
  }).length

  // % a tiempo: entregados con fecha_entrega_real <= fecha_planeada_entrega del FSM
  const entregadosConFechas = (despachos ?? []).filter(d =>
    d.estado === 'Entregado' && d.fecha_entrega_real && pedidoMap[d.pedido_id]?.fecha_planeada_entrega
  )
  const aTiempo = entregadosConFechas.filter(d =>
    new Date(d.fecha_entrega_real!) <= new Date(pedidoMap[d.pedido_id].fecha_planeada_entrega!)
  ).length
  const pctATiempo = entregadosConFechas.length > 0
    ? Math.round((aTiempo / entregadosConFechas.length) * 100)
    : null

  // Tiempo promedio de alistamiento: created_at → fecha_despacho (Despachado + Entregado)
  const despachadosConFecha = (despachos ?? []).filter(d =>
    (d.estado === 'Despachado' || d.estado === 'Entregado') && d.fecha_despacho && d.created_at
  )
  const avgAlistamiento = despachadosConFecha.length > 0
    ? Math.round(
        despachadosConFecha.reduce((acc, d) => {
          const dias = (new Date(d.fecha_despacho!).getTime() - new Date(d.created_at).getTime()) / 86_400_000
          return acc + dias
        }, 0) / despachadosConFecha.length
      )
    : null

  // Tiempo promedio en tránsito: fecha_despacho → fecha_entrega_real (solo Entregados)
  const entregadosConTransito = (despachos ?? []).filter(d =>
    d.estado === 'Entregado' && d.fecha_despacho && d.fecha_entrega_real
  )
  const avgTransito = entregadosConTransito.length > 0
    ? Math.round(
        entregadosConTransito.reduce((acc, d) => {
          const dias = (new Date(d.fecha_entrega_real!).getTime() - new Date(d.fecha_despacho!).getTime()) / 86_400_000
          return acc + dias
        }, 0) / entregadosConTransito.length
      )
    : null

  const grupos = [
    { label: 'Preparando', icon: '📋', color: 'border-yellow-500', textColor: 'text-yellow-400', items: (despachos ?? []).filter(d => d.estado === 'Preparando') },
    { label: 'Despachado', icon: '🚚', color: 'border-blue-500',   textColor: 'text-blue-400',   items: (despachos ?? []).filter(d => d.estado === 'Despachado') },
    { label: 'Entregado',  icon: '✅', color: 'border-green-500',  textColor: 'text-green-400',  items: (despachos ?? []).filter(d => d.estado === 'Entregado') },
  ]

  return (
    <div className="space-y-6">

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">Despachos</h1>
          <p className="text-zinc-500 text-sm mt-0.5">Salidas de bodega y confirmaciones de entrega</p>
        </div>
      </div>

      {/* KPIs — Volumen */}
      <div className="grid grid-cols-4 gap-4">
        {[
          { label: 'Total despachos', value: total,       color: 'border-zinc-700' },
          { label: 'En preparación',  value: preparando,  color: 'border-yellow-500' },
          { label: 'Despachados',     value: despachados, color: 'border-blue-500'   },
          { label: 'Entregados',      value: entregados,  color: 'border-green-500'  },
        ].map(k => (
          <div key={k.label} className={`bg-zinc-950 border-t-2 ${k.color} rounded-xl p-4`}>
            <p className="text-3xl font-bold text-white">{k.value}</p>
            <p className="text-xs text-zinc-500 mt-1">{k.label}</p>
          </div>
        ))}
      </div>

      {/* KPIs — Rendimiento logístico */}
      <div className="grid grid-cols-4 gap-4">
        {/* Despachos del mes */}
        <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-4">
          <div className="flex items-center justify-between mb-1">
            <p className="text-xs text-zinc-500 uppercase tracking-wider">Este mes</p>
            <span className="text-lg">📅</span>
          </div>
          <p className="text-2xl font-bold text-white">{despachosMes}</p>
          <p className="text-xs text-zinc-600 mt-0.5">despachos generados</p>
        </div>

        {/* % a tiempo */}
        <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-4">
          <div className="flex items-center justify-between mb-1">
            <p className="text-xs text-zinc-500 uppercase tracking-wider">A tiempo</p>
            <span className="text-lg">🎯</span>
          </div>
          {pctATiempo !== null ? (
            <>
              <p className={`text-2xl font-bold ${pctATiempo >= 80 ? 'text-green-400' : pctATiempo >= 50 ? 'text-yellow-400' : 'text-red-400'}`}>
                {pctATiempo}%
              </p>
              <div className="mt-1.5 h-1.5 bg-zinc-800 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${pctATiempo >= 80 ? 'bg-green-500' : pctATiempo >= 50 ? 'bg-yellow-500' : 'bg-red-500'}`}
                  style={{ width: `${pctATiempo}%` }}
                />
              </div>
              <p className="text-xs text-zinc-600 mt-1">{aTiempo} de {entregadosConFechas.length} entregas</p>
            </>
          ) : (
            <>
              <p className="text-2xl font-bold text-zinc-600">—</p>
              <p className="text-xs text-zinc-700 mt-0.5">sin datos suficientes</p>
            </>
          )}
        </div>

        {/* Tiempo promedio alistamiento */}
        <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-4">
          <div className="flex items-center justify-between mb-1">
            <p className="text-xs text-zinc-500 uppercase tracking-wider">Alistamiento</p>
            <span className="text-lg">⏱️</span>
          </div>
          {avgAlistamiento !== null ? (
            <>
              <p className={`text-2xl font-bold ${avgAlistamiento <= 1 ? 'text-green-400' : avgAlistamiento <= 3 ? 'text-yellow-400' : 'text-red-400'}`}>
                {avgAlistamiento}d
              </p>
              <p className="text-xs text-zinc-600 mt-0.5">promedio creación → despacho</p>
            </>
          ) : (
            <>
              <p className="text-2xl font-bold text-zinc-600">—</p>
              <p className="text-xs text-zinc-700 mt-0.5">sin despachos confirmados</p>
            </>
          )}
        </div>

        {/* Tiempo promedio tránsito */}
        <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-4">
          <div className="flex items-center justify-between mb-1">
            <p className="text-xs text-zinc-500 uppercase tracking-wider">Tránsito</p>
            <span className="text-lg">🚚</span>
          </div>
          {avgTransito !== null ? (
            <>
              <p className={`text-2xl font-bold ${avgTransito <= 2 ? 'text-green-400' : avgTransito <= 5 ? 'text-yellow-400' : 'text-red-400'}`}>
                {avgTransito}d
              </p>
              <p className="text-xs text-zinc-600 mt-0.5">promedio despacho → entrega</p>
            </>
          ) : (
            <>
              <p className="text-2xl font-bold text-zinc-600">—</p>
              <p className="text-xs text-zinc-700 mt-0.5">sin entregas completadas</p>
            </>
          )}
        </div>
      </div>

      {/* Grupos por estado */}
      {grupos.map(grupo => {
        if (grupo.items.length === 0) return null
        return (
          <div key={grupo.label} className="bg-zinc-950 border border-zinc-800 rounded-2xl overflow-hidden">
            <div className="p-4 border-b border-zinc-800 flex items-center gap-3">
              <span className="text-lg">{grupo.icon}</span>
              <h2 className="text-sm font-bold text-white">{grupo.label}</h2>
              <span className="px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-400 text-xs font-semibold">
                {grupo.items.length}
              </span>
            </div>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-zinc-800/60 text-[10px] text-zinc-500 uppercase tracking-widest">
                  <th className="px-4 py-2.5 text-left">Nº Despacho</th>
                  <th className="px-4 py-2.5 text-left">FSM / Proyecto</th>
                  <th className="px-4 py-2.5 text-center">Líneas</th>
                  <th className="px-4 py-2.5 text-left">Transportador</th>
                  <th className="px-4 py-2.5 text-left">Fecha despacho</th>
                  <th className="px-4 py-2.5 text-left">Entrega real</th>
                  <th className="px-4 py-2.5 text-left">Estado</th>
                  <th className="px-4 py-2.5 text-center">Documento</th>
                  <th className="px-4 py-2.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/40">
                {grupo.items.map(d => {
                  const fsm = pedidoMap[d.pedido_id]
                  return (
                    <tr key={d.id} className="hover:bg-zinc-900/40 transition-colors">
                      <td className="px-4 py-3">
                        <span className="font-mono text-xs font-bold text-amber-400">{d.numero_despacho}</span>
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-xs font-semibold text-zinc-300">{fsm?.numero_fsm ?? '—'}</p>
                        <p className="text-xs text-zinc-500 truncate max-w-[180px]">{fsm?.nombre_proyecto ?? '—'}</p>
                      </td>
                      <td className="px-4 py-3 text-center text-zinc-400 text-xs">
                        {lineasMap[d.id] ?? 0}
                      </td>
                      <td className="px-4 py-3 text-xs text-zinc-400">{d.transportador ?? '—'}</td>
                      <td className="px-4 py-3 text-xs text-zinc-400">{fmtFecha(d.fecha_despacho)}</td>
                      <td className="px-4 py-3 text-xs text-zinc-400">{fmtFecha(d.fecha_entrega_real)}</td>
                      <td className="px-4 py-3">
                        <span className={`text-xs px-2 py-0.5 rounded-full border font-semibold ${ESTADO_STYLES[d.estado] ?? 'bg-zinc-800 text-zinc-400 border-zinc-700'}`}>
                          {d.estado}
                        </span>
                      </td>
                      {/* Columna documento / estado remisión */}
                      <td className="px-4 py-3">
                        {d.estado === 'Preparando' ? (
                          /* Sin remisión aún — mostrar picking */
                          <a href={`/api/print/picking/${d.id}`} target="_blank" rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs text-zinc-500 hover:text-amber-400 transition-colors font-medium">
                            🗒️ <span>Picking</span>
                          </a>
                        ) : d.estado === 'Despachado' && !d.recibido_por ? (
                          /* Despachado, sin firma de recepción */
                          <div className="space-y-1">
                            <a href={`/api/print/remision/${d.id}`} target="_blank" rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-amber-400 transition-colors font-semibold">
                              📄 Remisión
                            </a>
                            <p className="text-[10px] text-yellow-500/80">Pte. firma cliente</p>
                          </div>
                        ) : (d.estado === 'Despachado' || d.estado === 'Entregado') && d.recibido_por ? (
                          /* Remisión firmada — entrega confirmada */
                          <div className="space-y-0.5">
                            <a href={`/api/print/remision/${d.id}`} target="_blank" rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 text-xs text-green-400 hover:text-green-300 transition-colors font-semibold">
                              ✅ Remisión
                            </a>
                            <p className="text-[10px] text-zinc-500 truncate max-w-[130px]">{d.recibido_por}</p>
                          </div>
                        ) : (
                          <span className="text-zinc-700 text-xs">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <Link href={`/ventas/despachos/${d.id}`}
                          className="text-xs text-zinc-500 hover:text-zinc-300 transition-colors font-semibold">
                          Ver →
                        </Link>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )
      })}

      {total === 0 && (
        <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-16 text-center">
          <p className="text-zinc-500">No hay despachos registrados aún</p>
          <p className="text-zinc-600 text-xs mt-1">Crea un despacho desde el detalle de una FSM con material RESERVADO</p>
        </div>
      )}
    </div>
  )
}
