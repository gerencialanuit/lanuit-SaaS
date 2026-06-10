import { supabase } from '@/lib/supabase'
import Link from 'next/link'

export const revalidate = 30

const ESTADO_STYLES: Record<string, string> = {
  'Pendiente':   'bg-yellow-500/20 text-yellow-400 border border-yellow-500/30',
  'En proceso':  'bg-blue-500/20 text-blue-400 border border-blue-500/30',
  'Completado':  'bg-green-500/20 text-green-400 border border-green-500/30',
  'Cancelado':   'bg-red-500/20 text-red-400 border border-red-500/30',
}

export default async function PedidosListPage() {
  const { data: pedidos } = await supabase
    .from('pedidos')
    .select('id, numero_fsm, nombre_proyecto, cotizacion_id, comercial_solicita, fecha_solicitud, fecha_planeada_entrega, estado, created_at')
    .order('created_at', { ascending: false })

  // Contar líneas por pedido
  const ids = (pedidos ?? []).map(p => p.id)
  let lineasMap: Record<string, number> = {}
  if (ids.length > 0) {
    const { data: lineas } = await supabase
      .from('pedidos_detalle')
      .select('pedido_id')
      .in('pedido_id', ids)
    ;(lineas ?? []).forEach(l => {
      lineasMap[l.pedido_id] = (lineasMap[l.pedido_id] ?? 0) + 1
    })
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Solicitudes de Material</h1>
          <p className="text-zinc-400 text-sm">Todos los formatos FSM registrados</p>
        </div>
        <Link href="/ventas/pedidos/nuevo"
          className="bg-amber-500 hover:bg-amber-400 text-gray-900 font-semibold px-4 py-2 rounded-lg text-sm transition-colors">
          + Nuevo FSM
        </Link>
      </div>

      <div className="bg-zinc-950 rounded-xl border border-zinc-800">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-zinc-400 border-b border-zinc-800 text-xs uppercase">
                <th className="text-left px-4 py-3">Número FSM</th>
                <th className="text-left px-4 py-3">Proyecto</th>
                <th className="text-left px-4 py-3">Cotización</th>
                <th className="text-left px-4 py-3">Comercial</th>
                <th className="text-left px-4 py-3">F. Solicitud</th>
                <th className="text-left px-4 py-3">F. Entrega</th>
                <th className="text-center px-4 py-3">Refs</th>
                <th className="text-center px-4 py-3">Estado</th>
                <th className="text-center px-4 py-3">Detalle</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800">
              {(pedidos ?? []).map(p => (
                <tr key={p.id} className="hover:bg-zinc-900 transition-colors">
                  <td className="px-4 py-3">
                    <Link href={`/ventas/pedidos/${p.id}`}
                      className="font-mono text-amber-400 hover:text-amber-300 font-semibold">
                      {p.numero_fsm}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-white font-medium">{p.nombre_proyecto}</td>
                  <td className="px-4 py-3 text-zinc-400 font-mono text-xs">
                    {p.cotizacion_id
                      ? <a href={`/ventas/cotizaciones/${p.cotizacion_id}`} className="text-amber-400/80 hover:underline">Ver cotiz.</a>
                      : '—'}
                  </td>
                  <td className="px-4 py-3 text-zinc-300 text-xs">{p.comercial_solicita}</td>
                  <td className="px-4 py-3 text-zinc-400 text-xs">{p.fecha_solicitud}</td>
                  <td className="px-4 py-3 text-zinc-400 text-xs">{p.fecha_planeada_entrega ?? '—'}</td>
                  <td className="px-4 py-3 text-center">
                    <span className="bg-zinc-800 text-zinc-300 px-2 py-0.5 rounded-full text-xs font-semibold">
                      {lineasMap[p.id] ?? 0}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-center">
                    <span className={`px-2 py-0.5 rounded-full text-xs ${ESTADO_STYLES[p.estado] ?? 'bg-zinc-800 text-zinc-400'}`}>
                      {p.estado}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-center">
                    <Link href={`/ventas/pedidos/${p.id}`}
                      className="text-xs text-zinc-400 hover:text-amber-400 transition-colors underline">
                      Ver
                    </Link>
                  </td>
                </tr>
              ))}
              {(!pedidos || pedidos.length === 0) && (
                <tr>
                  <td colSpan={9} className="px-4 py-16 text-center text-zinc-500">
                    Sin pedidos registrados.{' '}
                    <Link href="/ventas/pedidos/nuevo" className="text-amber-400 hover:underline">Crear el primero →</Link>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
