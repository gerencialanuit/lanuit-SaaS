import { supabase } from '@/lib/supabase'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import AccionesDespacho from '@/components/AccionesDespacho'
import DevolucionForm from '@/components/DevolucionForm'
import EvidenciasDespacho from '@/components/EvidenciasDespacho'

export const revalidate = 10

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

export default async function DespachoDetallePage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params

  const { data: despacho, error } = await supabase
    .from('despachos')
    .select('*, despachos_detalle(*)')
    .eq('id', id)
    .single()

  if (error || !despacho) return notFound()

  // Datos del FSM
  const { data: pedido } = await supabase
    .from('pedidos')
    .select('id, numero_fsm, nombre_proyecto, estado')
    .eq('id', despacho.pedido_id)
    .single()

  // Otros despachos de la misma FSM
  const { data: otrosDespachos } = await supabase
    .from('despachos')
    .select('id, numero_despacho, estado, fecha_despacho')
    .eq('pedido_id', despacho.pedido_id)
    .neq('id', id)
    .order('created_at', { ascending: false })

  const lineas = (despacho.despachos_detalle ?? []) as any[]

  // Evidencias fotográficas
  const { data: evidencias } = await supabase
    .from('despachos_evidencias')
    .select('id, storage_path, url, nombre, descripcion, tipo, created_at')
    .eq('despacho_id', id)
    .order('created_at', { ascending: false })

  return (
    <div className="space-y-5">

      {/* Breadcrumb */}
      <div className="flex items-center justify-between">
        <nav className="flex items-center gap-1.5 text-xs text-zinc-600">
          <Link href="/ventas/despachos" className="hover:text-zinc-400 transition-colors">Despachos</Link>
          <span>/</span>
          <span className="text-zinc-400 font-semibold">{despacho.numero_despacho}</span>
        </nav>
        <div className="flex items-center gap-2">
          {/* Picking list — disponible en estado Preparando */}
          {despacho.estado === 'Preparando' && (
            <a href={`/api/print/picking/${despacho.id}`} target="_blank" rel="noopener noreferrer"
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-400 hover:text-amber-400 text-xs font-semibold transition-colors">
              🗒️ Picking List
            </a>
          )}
          {/* Remisión — disponible cuando el despacho fue confirmado */}
          {(despacho.estado === 'Despachado' || despacho.estado === 'Entregado') && (
            <a href={`/api/print/remision/${despacho.id}`} target="_blank" rel="noopener noreferrer"
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-400 hover:text-amber-400 text-xs font-semibold transition-colors">
              📄 Remisión
            </a>
          )}
          <Link href="/ventas/despachos"
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-500 hover:text-zinc-300 text-xs font-semibold transition-colors">
            ← Volver
          </Link>
        </div>
      </div>

      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white font-mono">{despacho.numero_despacho}</h1>
          {pedido && (
            <div className="flex items-center gap-2 mt-1">
              <Link href={`/ventas/pedidos/${pedido.id}`}
                className="font-mono text-xs font-semibold text-amber-400 hover:text-amber-300 transition-colors">
                {pedido.numero_fsm}
              </Link>
              <span className="text-zinc-600">·</span>
              <span className="text-zinc-400 text-sm">{pedido.nombre_proyecto}</span>
            </div>
          )}
        </div>
        <span className={`px-3 py-1.5 rounded-full text-sm font-semibold border ${ESTADO_STYLES[despacho.estado] ?? 'bg-zinc-800 text-zinc-400 border-zinc-700'}`}>
          {despacho.estado}
        </span>
      </div>

      <div className="grid grid-cols-3 gap-4">

        {/* ── Columna principal ── */}
        <div className="col-span-2 space-y-4">

          {/* Líneas */}
          <div className="bg-zinc-950 border border-zinc-800 rounded-xl overflow-hidden">
            <div className="p-4 border-b border-zinc-800">
              <h2 className="text-sm font-semibold text-white">
                Líneas del despacho
                <span className="ml-2 text-xs text-zinc-500 font-normal">{lineas.length} referencia{lineas.length !== 1 ? 's' : ''}</span>
              </h2>
            </div>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-zinc-800 text-[10px] text-zinc-500 uppercase tracking-widest">
                  <th className="p-3 text-left">Referencia</th>
                  <th className="p-3 text-left">Descripción</th>
                  <th className="p-3 text-right">Cantidad</th>
                  <th className="p-3 text-left">Ubicación origen</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/60">
                {lineas.map((l: any) => (
                  <tr key={l.id} className="hover:bg-zinc-900/40">
                    <td className="p-3 font-mono text-xs font-semibold text-amber-400">{l.referencia}</td>
                    <td className="p-3 text-zinc-300 text-xs">{l.descripcion ?? '—'}</td>
                    <td className="p-3 text-right font-semibold text-white">{l.cantidad_despachada}</td>
                    <td className="p-3 text-xs text-zinc-500">{l.ubicacion_origen ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Evidencias fotográficas — visible desde Despachado en adelante */}
          {(despacho.estado === 'Despachado' || despacho.estado === 'Entregado') && (
            <EvidenciasDespacho
              despachoId={despacho.id}
              evidencias={(evidencias ?? []) as any[]}
            />
          )}

          {/* Info del despacho */}
          <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-5">
            <h2 className="text-sm font-semibold text-white mb-4">Información del despacho</h2>
            <div className="grid grid-cols-2 gap-y-3 gap-x-6 text-sm">
              {[
                ['Número',          despacho.numero_despacho],
                ['Tipo',            despacho.tipo_despacho === 'Interno' ? '🚛 Transporte propio' : '📦 Operador logístico'],
                ['Estado',          despacho.estado],
                ['Fecha despacho',  fmtFecha(despacho.fecha_despacho)],
                ['Confirmado por',  despacho.confirmado_por ?? '—'],
                ['Fecha entrega',   fmtFecha(despacho.fecha_entrega_real)],
                ['Recibido por',    despacho.recibido_por  ?? '—'],
              ].map(([label, val]) => (
                <div key={label}>
                  <p className="text-xs text-zinc-500">{label}</p>
                  <p className="text-white mt-0.5">{val}</p>
                </div>
              ))}
            </div>
            {despacho.observaciones && (
              <div className="mt-4 pt-4 border-t border-zinc-800">
                <p className="text-xs text-zinc-500">Observaciones</p>
                <p className="text-zinc-300 text-sm mt-1">{despacho.observaciones}</p>
              </div>
            )}
            {despacho.observaciones_entrega && (
              <div className="mt-4 pt-4 border-t border-zinc-800">
                <p className="text-xs text-zinc-500">Observaciones de entrega</p>
                <p className="text-zinc-300 text-sm mt-1">{despacho.observaciones_entrega}</p>
              </div>
            )}
          </div>

          {/* Otros despachos de la misma FSM */}
          {(otrosDespachos ?? []).length > 0 && (
            <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-4">
              <h2 className="text-sm font-semibold text-white mb-3">
                Otros despachos de {pedido?.numero_fsm}
              </h2>
              <div className="space-y-2">
                {(otrosDespachos ?? []).map((d: any) => (
                  <Link key={d.id} href={`/ventas/despachos/${d.id}`}
                    className="flex items-center justify-between px-3 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 transition-colors">
                    <span className="font-mono text-xs font-semibold text-zinc-300">{d.numero_despacho}</span>
                    <div className="flex items-center gap-3">
                      <span className="text-xs text-zinc-500">{fmtFecha(d.fecha_despacho)}</span>
                      <span className={`text-xs px-2 py-0.5 rounded-full border ${ESTADO_STYLES[d.estado] ?? 'bg-zinc-800 text-zinc-400 border-zinc-700'}`}>
                        {d.estado}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* ── Panel lateral: Acciones ── */}
        <div className="space-y-4">
          <AccionesDespacho
            despachoId={despacho.id}
            estado={despacho.estado}
            tipoDespacho={(despacho.tipo_despacho as 'Interno' | 'Externo') ?? 'Externo'}
            transportador={despacho.transportador}
            vehiculo={despacho.vehiculo}
            numeroGuia={despacho.numero_guia}
          />
          {/* Devolución — solo disponible cuando el despacho ya salió */}
          {(despacho.estado === 'Despachado' || despacho.estado === 'Entregado') && (
            <DevolucionForm
              despachoId={despacho.id}
              pedidoId={despacho.pedido_id}
              numeroDespacho={despacho.numero_despacho}
              lineas={lineas.map((l: any) => ({
                id:                  l.id,
                referencia:          l.referencia,
                descripcion:         l.descripcion ?? null,
                cantidad_despachada: l.cantidad_despachada,
              }))}
            />
          )}
        </div>

      </div>
    </div>
  )
}
