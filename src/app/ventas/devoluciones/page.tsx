import { supabase } from '@/lib/supabase'
import Link from 'next/link'

export const revalidate = 30

const ESTADO_STYLES: Record<string, string> = {
  'Pendiente': 'bg-yellow-500/20 text-yellow-400 border border-yellow-500/30',
  'Recibida':  'bg-green-500/20  text-green-400  border border-green-500/30',
  'Cancelada': 'bg-red-500/20    text-red-400    border border-red-500/30',
}

const fmtFecha = (iso: string | null) => {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' })
}

export default async function DevolucionesListPage() {
  const { data: devoluciones } = await supabase
    .from('devoluciones')
    .select('id, numero_devolucion, despacho_id, pedido_id, estado, motivo, fecha_devolucion, fecha_recepcion_real, recibido_por, created_at')
    .order('created_at', { ascending: false })

  // Enriquecer con datos de FSM y despacho
  const pedidoIds = [...new Set((devoluciones ?? []).map(d => d.pedido_id).filter(Boolean))]
  let pedidoMap: Record<string, { numero_fsm: string; nombre_proyecto: string }> = {}
  if (pedidoIds.length > 0) {
    const { data: pedidos } = await supabase
      .from('pedidos')
      .select('id, numero_fsm, nombre_proyecto')
      .in('id', pedidoIds)
    ;(pedidos ?? []).forEach((p: any) => {
      pedidoMap[p.id] = { numero_fsm: p.numero_fsm, nombre_proyecto: p.nombre_proyecto }
    })
  }

  const despachosIds = [...new Set((devoluciones ?? []).map(d => d.despacho_id).filter(Boolean))]
  let despachoMap: Record<string, { numero_despacho: string }> = {}
  if (despachosIds.length > 0) {
    const { data: despachos } = await supabase
      .from('despachos')
      .select('id, numero_despacho')
      .in('id', despachosIds)
    ;(despachos ?? []).forEach((d: any) => {
      despachoMap[d.id] = { numero_despacho: d.numero_despacho }
    })
  }

  // Contar líneas por devolución
  const devIds = (devoluciones ?? []).map(d => d.id)
  let lineasMap: Record<string, number> = {}
  if (devIds.length > 0) {
    const { data: lineas } = await supabase
      .from('devoluciones_detalle')
      .select('devolucion_id')
      .in('devolucion_id', devIds)
    ;(lineas ?? []).forEach((l: any) => {
      lineasMap[l.devolucion_id] = (lineasMap[l.devolucion_id] ?? 0) + 1
    })
  }

  const total     = (devoluciones ?? []).length
  const pendientes = (devoluciones ?? []).filter(d => d.estado === 'Pendiente').length
  const recibidas  = (devoluciones ?? []).filter(d => d.estado === 'Recibida').length

  const grupos = [
    { label: 'Pendiente', icon: '📦', color: 'border-yellow-500', items: (devoluciones ?? []).filter(d => d.estado === 'Pendiente') },
    { label: 'Recibida',  icon: '✅', color: 'border-green-500',  items: (devoluciones ?? []).filter(d => d.estado === 'Recibida') },
    { label: 'Cancelada', icon: '❌', color: 'border-red-500',    items: (devoluciones ?? []).filter(d => d.estado === 'Cancelada') },
  ]

  return (
    <div className="space-y-6">

      {/* Header */}
      <div>
        <h1 className="text-xl font-bold text-white">Devoluciones</h1>
        <p className="text-zinc-500 text-sm mt-0.5">Retorno de mercancía al almacén desde despachos</p>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-3 gap-4">
        {[
          { label: 'Total devoluciones', value: total,      color: 'border-zinc-700'    },
          { label: 'Pendientes',         value: pendientes, color: 'border-yellow-500'  },
          { label: 'Recibidas',          value: recibidas,  color: 'border-green-500'   },
        ].map(k => (
          <div key={k.label} className={`bg-zinc-950 border-t-2 ${k.color} rounded-xl p-4`}>
            <p className="text-3xl font-bold text-white">{k.value}</p>
            <p className="text-xs text-zinc-500 mt-1">{k.label}</p>
          </div>
        ))}
      </div>

      {/* Grupos */}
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
                  <th className="px-4 py-2.5 text-left">Nº Devolución</th>
                  <th className="px-4 py-2.5 text-left">Despacho</th>
                  <th className="px-4 py-2.5 text-left">FSM / Proyecto</th>
                  <th className="px-4 py-2.5 text-center">Líneas</th>
                  <th className="px-4 py-2.5 text-left">Motivo</th>
                  <th className="px-4 py-2.5 text-left">Fecha</th>
                  <th className="px-4 py-2.5 text-left">Estado</th>
                  <th className="px-4 py-2.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/40">
                {grupo.items.map(d => {
                  const fsm      = pedidoMap[d.pedido_id]
                  const despacho = despachoMap[d.despacho_id]
                  return (
                    <tr key={d.id} className="hover:bg-zinc-900/40 transition-colors">
                      <td className="px-4 py-3">
                        <span className="font-mono text-xs font-bold text-red-400">{d.numero_devolucion}</span>
                      </td>
                      <td className="px-4 py-3">
                        <Link href={`/ventas/despachos/${d.despacho_id}`}
                          className="font-mono text-xs font-semibold text-amber-400 hover:text-amber-300 transition-colors">
                          {despacho?.numero_despacho ?? '—'}
                        </Link>
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-xs font-semibold text-zinc-300">{fsm?.numero_fsm ?? '—'}</p>
                        <p className="text-xs text-zinc-500 truncate max-w-[160px]">{fsm?.nombre_proyecto ?? '—'}</p>
                      </td>
                      <td className="px-4 py-3 text-center text-zinc-400 text-xs">
                        {lineasMap[d.id] ?? 0}
                      </td>
                      <td className="px-4 py-3 text-xs text-zinc-400 max-w-[180px] truncate">{d.motivo ?? '—'}</td>
                      <td className="px-4 py-3 text-xs text-zinc-400">{fmtFecha(d.fecha_devolucion)}</td>
                      <td className="px-4 py-3">
                        <span className={`text-xs px-2 py-0.5 rounded-full border font-semibold ${ESTADO_STYLES[d.estado] ?? 'bg-zinc-800 text-zinc-400 border-zinc-700'}`}>
                          {d.estado}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <Link href={`/ventas/devoluciones/${d.id}`}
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
          <p className="text-zinc-500">No hay devoluciones registradas</p>
          <p className="text-zinc-600 text-xs mt-1">Registra una devolución desde el detalle de un despacho</p>
        </div>
      )}
    </div>
  )
}
