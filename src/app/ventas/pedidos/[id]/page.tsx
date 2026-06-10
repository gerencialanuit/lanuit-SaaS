import { supabase } from '@/lib/supabase'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import LineasPedidoTable from '@/components/LineasPedidoTable'
import CambiarFechaEntregaFSM from '@/components/CambiarFechaEntregaFSM'

export const revalidate = 30

const ESTADO_STYLES: Record<string, string> = {
  'Pendiente':  'bg-yellow-500/20 text-yellow-400 border border-yellow-500/30',
  'En proceso': 'bg-blue-500/20   text-blue-400   border border-blue-500/30',
  'Completado': 'bg-green-500/20  text-green-400  border border-green-500/30',
  'Entregada':  'bg-teal-500/20   text-teal-400   border border-teal-500/30',
  'Cancelado':  'bg-red-500/20    text-red-400    border border-red-500/30',
}

const DESPACHO_ESTADO_STYLES: Record<string, string> = {
  'Preparando': 'bg-yellow-500/20 text-yellow-400 border border-yellow-500/30',
  'Despachado': 'bg-blue-500/20   text-blue-400   border border-blue-500/30',
  'Entregado':  'bg-green-500/20  text-green-400  border border-green-500/30',
}

const ESTADO_ABAST_STYLES: Record<string, string> = {
  'Pendiente Aprobación': 'bg-yellow-500/20 text-yellow-400 border border-yellow-500/30',
  'Aprobado':             'bg-green-500/20 text-green-400 border border-green-500/30',
  'Rechazado':            'bg-red-500/20 text-red-400 border border-red-500/30',
}


export default async function PedidoDetallePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ success?: string; from?: string }>
}) {
  const { id } = await params
  const { success, from } = await searchParams

  const { data: pedido } = await supabase
    .from('pedidos')
    .select('*')
    .eq('id', id)
    .single()

  if (!pedido) return notFound()

  const { data: lineas } = await supabase
    .from('pedidos_detalle')
    .select('*, estado_linea, cantidad_reservada, cantidad_por_comprar')
    .eq('pedido_id', id)
    .order('lineal', { ascending: true, nullsFirst: false })
    .order('orden')

  // Despachos de esta FSM
  const { data: despachos = [] } = await supabase
    .from('despachos')
    .select('id, numero_despacho, estado, fecha_despacho, fecha_entrega_real, transportador, numero_guia')
    .eq('pedido_id', id)
    .order('created_at', { ascending: false })

  // Historial de cambios de fecha de entrega (FSM)
  const { data: historialFecha = [] } = await supabase
    .from('pedidos_cambios_fecha')
    .select('*')
    .eq('pedido_id', id)
    .order('created_at', { ascending: false })

  // Notificaciones de cambios ETA en OCs vinculadas a este FSM
  let alertasEtaOC: Array<{
    oc_id: string; numero_oc: string
    fecha_anterior: string | null; fecha_nueva: string
    motivo: string | null; usuario: string | null; created_at: string
  }> = []
  try {
    if (pedido.numero_fsm) {
      // Buscar líneas de OC que referencien este FSM
      const { data: ocLineas } = await supabase
        .from('ordenes_compra_detalle')
        .select('orden_compra_id')
        .contains('fsm_numeros', [pedido.numero_fsm])
      const ocIds = [...new Set((ocLineas ?? []).map((l: any) => l.orden_compra_id).filter(Boolean))]
      if (ocIds.length > 0) {
        const { data: cambios } = await supabase
          .from('ordenes_compra_cambios_eta')
          .select('*')
          .in('orden_compra_id', ocIds)
          .order('created_at', { ascending: false })
        alertasEtaOC = (cambios ?? []).map((c: any) => ({ oc_id: c.orden_compra_id, ...c }))
      }
    }
  } catch { /* tabla puede no existir aún */ }

  // ── Calcular estado de llenado/abastecimiento de la FSM ──────────────────
  const lineasArr = lineas ?? []
  const totalLineas    = lineasArr.length
  const nReservado     = lineasArr.filter(l => l.estado_linea === 'RESERVADO').length
  const nParcial       = lineasArr.filter(l => l.estado_linea === 'PARCIAL').length
  const nEnCompra      = lineasArr.filter(l => l.estado_linea === 'PENDIENTE_COMPRA').length
  const nPendiente     = lineasArr.filter(l => !l.estado_linea || l.estado_linea === 'PENDIENTE').length

  type BannerType = 'success' | 'warning' | 'danger' | 'info' | 'neutral'
  type Banner = { type: BannerType; icono: string; titulo: string; desc: string }

  const calcBanner = (): Banner | null => {
    if (pedido.estado === 'Cancelado')
      return { type: 'danger',  icono: '✗',  titulo: 'FSM Cancelada',              desc: 'Esta solicitud de material ha sido cancelada y no se procesará.' }

    if (pedido.estado === 'Completado')
      return { type: 'success', icono: '✓',  titulo: 'FSM Completada',             desc: 'El material fue entregado en su totalidad al proyecto.' }

    if (pedido.estado_abastecimiento === 'Rechazado')
      return { type: 'danger',  icono: '✗',  titulo: 'Rechazada por Abastecimiento', desc: 'El área de abastecimiento rechazó esta solicitud. Contactar para revisar.' }

    if (totalLineas === 0) return null

    if (nReservado === totalLineas)
      return { type: 'success', icono: '✅', titulo: 'Completamente abastecida',    desc: `Todas las ${totalLineas} referencias están reservadas en inventario y listas para despacho.` }

    if (nReservado > 0 && nEnCompra > 0 && nParcial === 0)
      return { type: 'warning', icono: '📦', titulo: 'Abastecimiento parcial',      desc: `${nReservado} reservadas · ${nEnCompra} en proceso de compra · ${nPendiente > 0 ? `${nPendiente} pendientes` : ''}`.replace(/\s·\s$/, '') }

    if (nReservado > 0 || nParcial > 0)
      return { type: 'warning', icono: '📦', titulo: 'Reserva parcial',             desc: `${nReservado} completas · ${nParcial > 0 ? `${nParcial} parciales · ` : ''}${nEnCompra > 0 ? `${nEnCompra} en compra · ` : ''}${nPendiente > 0 ? `${nPendiente} sin asignar` : ''}`.replace(/\s·\s$/, '') }

    if (nEnCompra > 0 && nReservado === 0 && nParcial === 0)
      return { type: 'info',    icono: '🛒', titulo: 'Pendiente de compra',         desc: `${nEnCompra} referencia${nEnCompra > 1 ? 's' : ''} gestionada${nEnCompra > 1 ? 's' : ''} por compras. Sin stock disponible actualmente.` }

    if (pedido.estado_abastecimiento === 'Aprobado')
      return { type: 'info',    icono: '✓',  titulo: 'Aprobada — en proceso',       desc: 'La FSM fue aprobada por abastecimiento y está siendo procesada.' }

    if (pedido.estado_abastecimiento === 'Pendiente Aprobación')
      return { type: 'neutral', icono: '⏳', titulo: 'Pendiente de aprobación',     desc: 'El área de abastecimiento aún no ha revisado esta solicitud.' }

    return null
  }

  const banner = calcBanner()

  const BANNER_STYLES: Record<BannerType, { wrap: string; title: string; desc: string; icon: string }> = {
    success: { wrap: 'bg-green-500/10  border-green-500/30',  title: 'text-green-300',  desc: 'text-green-400/70',  icon: 'text-green-400'  },
    warning: { wrap: 'bg-amber-500/10  border-amber-500/30',  title: 'text-amber-300',  desc: 'text-amber-400/70',  icon: 'text-amber-400'  },
    danger:  { wrap: 'bg-red-500/10    border-red-500/30',    title: 'text-red-300',    desc: 'text-red-400/70',    icon: 'text-red-400'    },
    info:    { wrap: 'bg-blue-500/10   border-blue-500/30',   title: 'text-blue-300',   desc: 'text-blue-400/70',   icon: 'text-blue-400'   },
    neutral: { wrap: 'bg-zinc-800/60   border-zinc-700',      title: 'text-zinc-300',   desc: 'text-zinc-500',      icon: 'text-zinc-400'   },
  }

  return (
    <div className="space-y-6">

      {/* ── Mensaje de éxito ── */}
      {success === 'fsm-created' && (
        <div className="bg-green-500/10 border border-green-500/40 rounded-lg px-4 py-3 text-sm text-green-400">
          ✓ <span className="font-semibold">Solicitud de material FSM creada exitosamente</span>
          <br />
          <span className="text-xs text-green-300 mt-1 block">
            Estado: <span className="font-medium text-yellow-300">Pendiente por aprobación de abastecimiento</span>
          </span>
        </div>
      )}

      {/* ── Alerta: cambios ETA en OCs vinculadas ── */}
      {alertasEtaOC.length > 0 && (
        <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-4 space-y-3">
          <div className="flex items-center gap-2">
            <span className="text-amber-400 text-lg">⚠️</span>
            <div>
              <p className="text-sm font-semibold text-amber-300">
                Cambio{alertasEtaOC.length > 1 ? 's' : ''} de Fecha Est. Entrega FSM en {alertasEtaOC.length > 1 ? 'órdenes de compra' : 'orden de compra'} vinculada{alertasEtaOC.length > 1 ? 's' : ''}
              </p>
              <p className="text-xs text-amber-400/70 mt-0.5">La fecha de llegada de la mercancía fue modificada por el área de compras</p>
            </div>
          </div>
          <div className="space-y-2">
            {alertasEtaOC.map((a, i) => {
              const fmtD = (iso: string | null) => {
                if (!iso) return '—'
                const dt = new Date(iso.includes('T') ? iso : iso + 'T12:00:00')
                return dt.toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' })
              }
              const fmtTs = (iso: string) => {
                const dt = new Date(iso)
                return dt.toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' }) +
                  ' ' + dt.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit', hour12: false })
              }
              return (
                <div key={i} className="bg-amber-500/5 border border-amber-500/20 rounded-lg px-3 py-2.5 text-xs space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono font-bold text-amber-400">{a.numero_oc}</span>
                    <span className="text-zinc-600">·</span>
                    {a.fecha_anterior && (
                      <>
                        <span className="text-zinc-500 line-through">{fmtD(a.fecha_anterior)}</span>
                        <span className="text-zinc-600">→</span>
                      </>
                    )}
                    <span className="text-white font-semibold">{fmtD(a.fecha_nueva)}</span>
                    <span className="ml-auto text-[10px] text-zinc-600">{fmtTs(a.created_at)}</span>
                  </div>
                  {a.motivo && (
                    <p className="text-zinc-300 italic">"{a.motivo}"</p>
                  )}
                  {a.usuario && a.usuario !== 'sistema' && (
                    <p className="text-zinc-600">por {a.usuario}</p>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* ── Encabezado ── */}
      <div className="flex items-start justify-between">
        <div>
          <div className="flex items-center gap-3 mb-1">
            <Link href={from ? decodeURIComponent(from) : "/ventas"} className="text-zinc-500 hover:text-zinc-300 text-sm">
              ← {from ? 'Volver' : 'Ventas'}
            </Link>
          </div>
          <h1 className="text-2xl font-bold text-white font-mono">{pedido.numero_fsm}</h1>
          <p className="text-zinc-400 text-sm mt-0.5">{pedido.nombre_proyecto}</p>
        </div>
        <div className="text-right">
          <p className="text-[10px] font-semibold text-white uppercase tracking-widest mb-1">Estado de Aprobación Abastecimiento</p>
          <span className={`px-3 py-1 rounded-full text-sm border ${ESTADO_ABAST_STYLES[pedido.estado_abastecimiento] ?? 'bg-zinc-800 text-zinc-500 border-zinc-700'}`}>
            {pedido.estado_abastecimiento || 'Sin revisar'}
          </span>
        </div>
      </div>

      {/* ── Banner estado de llenado/abastecimiento ── */}
      {banner && (() => {
        const s = BANNER_STYLES[banner.type]
        return (
          <div>
            <p className="text-[10px] font-semibold text-white uppercase tracking-widest mb-2">Estado de Llenado</p>
          <div className={`flex items-start gap-3 px-4 py-3.5 rounded-xl border ${s.wrap}`}>
            <span className={`text-xl leading-none mt-0.5 shrink-0 ${s.icon}`}>{banner.icono}</span>
            <div className="min-w-0">
              <p className={`text-sm font-bold ${s.title}`}>{banner.titulo}</p>
              <p className={`text-xs mt-0.5 ${s.desc}`}>{banner.desc}</p>
              {totalLineas > 0 && banner.type !== 'danger' && pedido.estado !== 'Completado' && (
                <div className="flex items-center gap-3 mt-2 flex-wrap">
                  {nReservado > 0 && <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-green-500/15 text-green-400 border border-green-500/25">✓ {nReservado} reservadas</span>}
                  {nParcial   > 0 && <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-400 border border-amber-500/25">◑ {nParcial} parciales</span>}
                  {nEnCompra  > 0 && <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-red-500/15   text-red-400   border border-red-500/25">🛒 {nEnCompra} en compra</span>}
                  {nPendiente > 0 && <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-zinc-700/60  text-zinc-400  border border-zinc-600">⏳ {nPendiente} sin asignar</span>}
                </div>
              )}
            </div>
          </div>
          </div>
        )
      })()}

      <div className="grid grid-cols-3 gap-4">

        {/* ── Datos del pedido ── */}
        <div className="col-span-2 space-y-4">

          {/* Ficha encabezado */}
          <div className="bg-zinc-950 rounded-xl border border-zinc-800 p-5">
            <h2 className="text-sm font-semibold text-zinc-400 uppercase mb-4">Datos del pedido</h2>
            <div className="grid grid-cols-2 gap-y-3 gap-x-6 text-sm">
              {[
                ['Número FSM',      pedido.numero_fsm],
                ['Comercial',       pedido.comercial_solicita],
                ['Fecha solicitud', pedido.fecha_solicitud],
                ['Ciudad de entrega', pedido.ciudad_entrega ?? '—'],
                ['Persona recibe',  pedido.persona_recibe ?? '—'],
                ['Celular',         pedido.numero_celular ?? '—'],
              ].map(([label, val]) => (
                <div key={label}>
                  <p className="text-xs text-zinc-500">{label}</p>
                  <p className="text-white mt-0.5">{val}</p>
                </div>
              ))}
            </div>

            {/* Fecha de entrega con historial de cambios */}
            <div className="mt-4 pt-4 border-t border-zinc-800">
              <CambiarFechaEntregaFSM
                pedidoId={id}
                fechaActual={pedido.fecha_planeada_entrega ?? null}
                historial={historialFecha ?? []}
              />
            </div>

            {pedido.observaciones_entrega && (
              <div className="mt-4 pt-4 border-t border-zinc-800">
                <p className="text-xs text-zinc-500">Observaciones de entrega</p>
                <p className="text-zinc-300 text-sm mt-1">{pedido.observaciones_entrega}</p>
              </div>
            )}
          </div>

          {/* ── Tabla de referencias agrupadas ── */}
          <div className="bg-zinc-950 rounded-xl border border-zinc-800">
            <div className="p-4 border-b border-zinc-800">
              <h2 className="text-sm font-semibold text-white">
                Referencias — {(lineas ?? []).length} ítem(s)
              </h2>
            </div>
            <LineasPedidoTable lineas={lineas ?? []} pedidoId={id} />
          </div>

          {/* ── Despachos de esta FSM ── */}
          <div className="bg-zinc-950 rounded-xl border border-zinc-800 overflow-hidden">
            <div className="p-4 border-b border-zinc-800 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                🚚 Despachos
                {(despachos ?? []).length > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-400 text-xs font-semibold">
                    {(despachos ?? []).length}
                  </span>
                )}
              </h2>
              {/* Botón Nuevo Despacho si hay líneas RESERVADO */}
              {(lineas ?? []).some(l => l.estado_linea === 'RESERVADO') && pedido.estado !== 'Cancelado' && (
                <Link
                  href={`/ventas/despachos/nuevo?fsm=${id}`}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold transition-colors">
                  + Nuevo Despacho
                </Link>
              )}
            </div>

            {(despachos ?? []).length === 0 ? (
              <p className="p-5 text-xs text-zinc-600 text-center">No hay despachos registrados para esta FSM</p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-zinc-800/60 text-[10px] text-zinc-500 uppercase tracking-widest">
                    <th className="px-4 py-2.5 text-left">Nº Despacho</th>
                    <th className="px-4 py-2.5 text-left">Fecha</th>
                    <th className="px-4 py-2.5 text-left">Transportador</th>
                    <th className="px-4 py-2.5 text-left">Estado</th>
                    <th className="px-4 py-2.5" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/40">
                  {(despachos ?? []).map((d: any) => (
                    <tr key={d.id} className="hover:bg-zinc-900/40 transition-colors">
                      <td className="px-4 py-2.5 font-mono text-xs font-bold text-amber-400">{d.numero_despacho}</td>
                      <td className="px-4 py-2.5 text-xs text-zinc-400">
                        {d.fecha_despacho
                          ? new Date(d.fecha_despacho).toLocaleDateString('es-CO', { day: '2-digit', month: 'short' })
                          : '—'}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-zinc-400">{d.transportador ?? '—'}</td>
                      <td className="px-4 py-2.5">
                        <span className={`text-xs px-2 py-0.5 rounded-full border font-semibold ${DESPACHO_ESTADO_STYLES[d.estado] ?? 'bg-zinc-800 text-zinc-400 border-zinc-700'}`}>
                          {d.estado}
                        </span>
                      </td>
                      <td className="px-4 py-2.5">
                        <Link href={`/ventas/despachos/${d.id}`}
                          className="text-xs text-zinc-500 hover:text-zinc-300 transition-colors font-semibold">
                          Ver →
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* ── Panel lateral ── */}
        <div className="space-y-4">

          {/* Estado de proceso — solo lectura, se actualiza automáticamente */}
          <div className="bg-zinc-950 rounded-xl border border-zinc-800 p-4">
            <p className="text-[10px] font-semibold text-white uppercase tracking-widest mb-3">Estado de Proceso</p>
            <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-semibold border ${ESTADO_STYLES[pedido.estado] ?? 'bg-zinc-800 text-zinc-400 border-zinc-700'}`}>
              ● {pedido.estado ?? 'Pendiente'}
            </span>
            <p className="text-[10px] text-zinc-600 mt-2">Se actualiza automáticamente con el flujo</p>
          </div>

          {/* Resumen rápido */}
          <div className="bg-zinc-950 rounded-xl border border-zinc-800 p-4 space-y-3">
            <h3 className="text-sm font-semibold text-white">Resumen</h3>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-zinc-400">Total referencias</span>
                <span className="text-white font-semibold">{(lineas ?? []).length}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Lineales</span>
                <span className="text-white font-semibold">
                  {[...new Set((lineas ?? []).filter(l => l.lineal).map(l => l.lineal))].length}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Sin lineal</span>
                <span className="text-white font-semibold">{(lineas ?? []).filter(l => !l.lineal).length}</span>
              </div>
            </div>
          </div>

          {/* Volver */}
          <Link href="/ventas"
            className="flex items-center gap-2 w-full text-left px-3 py-2 rounded-lg text-sm bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-white transition-colors">
            <span>←</span> Volver a la lista
          </Link>
        </div>

      </div>

    </div>
  )
}
