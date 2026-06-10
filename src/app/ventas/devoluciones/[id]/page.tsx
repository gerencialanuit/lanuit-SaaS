import { supabase } from '@/lib/supabase'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import AccionesDevolucion from '@/components/AccionesDevolucion'

export const revalidate = 10

const ESTADO_STYLES: Record<string, string> = {
  'Pendiente': 'bg-yellow-500/20 text-yellow-400 border border-yellow-500/30',
  'Recibida':  'bg-green-500/20  text-green-400  border border-green-500/30',
  'Cancelada': 'bg-red-500/20    text-red-400    border border-red-500/30',
}

const ESTADO_PROD_STYLES: Record<string, string> = {
  'Bueno':     'text-green-400',
  'Dañado':    'text-red-400',
  'Incompleto':'text-yellow-400',
}

const fmtFecha = (iso: string | null) => {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' })
}

export default async function DevolucionDetallePage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params

  const { data: devolucion, error } = await supabase
    .from('devoluciones')
    .select('*, devoluciones_detalle(*)')
    .eq('id', id)
    .single()

  if (error || !devolucion) return notFound()

  const { data: pedido } = await supabase
    .from('pedidos')
    .select('id, numero_fsm, nombre_proyecto')
    .eq('id', devolucion.pedido_id)
    .maybeSingle()

  const { data: despacho } = await supabase
    .from('despachos')
    .select('id, numero_despacho, estado')
    .eq('id', devolucion.despacho_id)
    .maybeSingle()

  const lineas = (devolucion.devoluciones_detalle ?? []) as any[]
  const totalUnidades = lineas.reduce((acc: number, l: any) => acc + (l.cantidad_devuelta ?? 0), 0)

  return (
    <div className="space-y-5">

      {/* Breadcrumb */}
      <div className="flex items-center justify-between">
        <nav className="flex items-center gap-1.5 text-xs text-zinc-600">
          <Link href="/ventas/devoluciones" className="hover:text-zinc-400 transition-colors">Devoluciones</Link>
          <span>/</span>
          <span className="text-zinc-400 font-semibold">{devolucion.numero_devolucion}</span>
        </nav>
        <Link href="/ventas/devoluciones"
          className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-500 hover:text-zinc-300 text-xs font-semibold transition-colors">
          ← Volver
        </Link>
      </div>

      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold text-red-400 font-mono">{devolucion.numero_devolucion}</h1>
          <div className="flex items-center gap-3 mt-1 flex-wrap">
            {despacho && (
              <Link href={`/ventas/despachos/${despacho.id}`}
                className="font-mono text-xs font-semibold text-amber-400 hover:text-amber-300 transition-colors">
                ↩ {despacho.numero_despacho}
              </Link>
            )}
            {pedido && (
              <>
                <span className="text-zinc-600">·</span>
                <Link href={`/ventas/pedidos/${pedido.id}`}
                  className="font-mono text-xs font-semibold text-amber-400 hover:text-amber-300 transition-colors">
                  {pedido.numero_fsm}
                </Link>
                <span className="text-zinc-600">·</span>
                <span className="text-zinc-400 text-sm">{pedido.nombre_proyecto}</span>
              </>
            )}
          </div>
        </div>
        <span className={`px-3 py-1.5 rounded-full text-sm font-semibold border ${ESTADO_STYLES[devolucion.estado] ?? 'bg-zinc-800 text-zinc-400 border-zinc-700'}`}>
          {devolucion.estado}
        </span>
      </div>

      <div className="grid grid-cols-3 gap-4">

        {/* ── Columna principal ── */}
        <div className="col-span-2 space-y-4">

          {/* Líneas */}
          <div className="bg-zinc-950 border border-zinc-800 rounded-xl overflow-hidden">
            <div className="p-4 border-b border-zinc-800 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">
                Líneas devueltas
                <span className="ml-2 text-xs text-zinc-500 font-normal">
                  {lineas.length} referencia{lineas.length !== 1 ? 's' : ''} · {totalUnidades} unidad{totalUnidades !== 1 ? 'es' : ''}
                </span>
              </h2>
            </div>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-zinc-800 text-[10px] text-zinc-500 uppercase tracking-widest">
                  <th className="p-3 text-left">Referencia</th>
                  <th className="p-3 text-left">Descripción</th>
                  <th className="p-3 text-right">Cantidad</th>
                  <th className="p-3 text-left">Estado</th>
                  <th className="p-3 text-left">Observación</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/60">
                {lineas.map((l: any) => (
                  <tr key={l.id} className="hover:bg-zinc-900/40">
                    <td className="p-3 font-mono text-xs font-semibold text-amber-400">{l.referencia}</td>
                    <td className="p-3 text-zinc-300 text-xs">{l.descripcion ?? '—'}</td>
                    <td className="p-3 text-right font-semibold text-white">{l.cantidad_devuelta}</td>
                    <td className="p-3 text-xs">
                      <span className={`font-semibold ${ESTADO_PROD_STYLES[l.estado_producto] ?? 'text-zinc-400'}`}>
                        {l.estado_producto ?? '—'}
                      </span>
                    </td>
                    <td className="p-3 text-xs text-zinc-500">{l.motivo_linea ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Info de la devolución */}
          <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-5">
            <h2 className="text-sm font-semibold text-white mb-4">Información de la devolución</h2>
            <div className="grid grid-cols-2 gap-y-3 gap-x-6 text-sm">
              {[
                ['Número',            devolucion.numero_devolucion],
                ['Estado',            devolucion.estado],
                ['Fecha devolución',  fmtFecha(devolucion.fecha_devolucion)],
                ['Fecha recepción',   fmtFecha(devolucion.fecha_recepcion_real)],
                ['Recibido por',      devolucion.recibido_por ?? '—'],
                ['Despacho origen',   despacho?.numero_despacho ?? '—'],
              ].map(([label, val]) => (
                <div key={label}>
                  <p className="text-xs text-zinc-500">{label}</p>
                  <p className="text-white mt-0.5">{val}</p>
                </div>
              ))}
            </div>
            <div className="mt-4 pt-4 border-t border-zinc-800">
              <p className="text-xs text-zinc-500">Motivo</p>
              <p className="text-zinc-300 text-sm mt-1">{devolucion.motivo ?? '—'}</p>
            </div>
            {devolucion.observaciones && (
              <div className="mt-4 pt-4 border-t border-zinc-800">
                <p className="text-xs text-zinc-500">Observaciones</p>
                <p className="text-zinc-300 text-sm mt-1">{devolucion.observaciones}</p>
              </div>
            )}
          </div>
        </div>

        {/* ── Panel lateral ── */}
        <div>
          {devolucion.estado === 'Pendiente' && (
            <AccionesDevolucion devolucionId={devolucion.id} />
          )}
          {devolucion.estado === 'Recibida' && (
            <div className="bg-green-500/10 border border-green-500/30 rounded-xl p-4">
              <p className="text-sm font-semibold text-green-400">✓ Mercancía recibida</p>
              <p className="text-xs text-green-400/70 mt-1">
                Recibido por: {devolucion.recibido_por ?? '—'}
              </p>
              <p className="text-xs text-green-400/50 mt-0.5">
                {fmtFecha(devolucion.fecha_recepcion_real)}
              </p>
            </div>
          )}
          {devolucion.estado === 'Cancelada' && (
            <div className="bg-red-500/10 border border-red-500/20 rounded-xl p-4">
              <p className="text-sm font-semibold text-red-400">Devolución cancelada</p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
