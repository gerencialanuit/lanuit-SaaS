import { supabase } from '@/lib/supabase'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import AccionesTraspaso from '@/components/AccionesTraspaso'

export const revalidate = 5

const fmtFecha = (iso: string | null) => {
  if (!iso) return '—'
  return new Date(iso).toLocaleString('es-CO', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}
const fmtNum = (n: number) => n.toLocaleString('es-CO')

const ESTADO_STYLES: Record<string, string> = {
  'Borrador':    'bg-zinc-800 text-zinc-400 border border-zinc-700',
  'Aprobado':    'bg-blue-500/20 text-blue-400 border border-blue-500/30',
  'En Tránsito': 'bg-yellow-500/20 text-yellow-400 border border-yellow-500/30',
  'Recibido':    'bg-green-500/20 text-green-400 border border-green-500/30',
  'Cancelado':   'bg-red-500/20 text-red-400 border border-red-500/30',
}

// Timeline del workflow
const PASOS = [
  { estado: 'Borrador',    label: 'Solicitud creada',   icono: '📝' },
  { estado: 'Aprobado',    label: 'Aprobado',            icono: '✅' },
  { estado: 'En Tránsito', label: 'En tránsito',         icono: '🚚' },
  { estado: 'Recibido',    label: 'Recibido en destino', icono: '📍' },
]

const ORDEN_ESTADO: Record<string, number> = {
  Borrador: 0, Aprobado: 1, 'En Tránsito': 2, Recibido: 3, Cancelado: -1,
}

export default async function TraspasoDetallePage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params

  const { data: trp, error } = await supabase
    .from('traspasos')
    .select('*')
    .eq('id', id)
    .single()

  if (error || !trp) return notFound()

  // Stock actual del producto
  const { data: inv } = await supabase
    .from('inventario_resumen')
    .select('cantidad_total, cantidad_disponible')
    .eq('referencia', trp.referencia)
    .maybeSingle()

  // Movimientos relacionados
  const { data: movs } = await supabase
    .from('movimientos')
    .select('id_evento, fecha, tipo_movimiento, cantidad, ubicacion_origen, ubicacion_destino, context')
    .ilike('context', `%${trp.numero_traspaso}%`)
    .order('fecha', { ascending: true })

  const pasoActual = ORDEN_ESTADO[trp.estado] ?? -1

  return (
    <div className="space-y-5">

      {/* Breadcrumb */}
      <nav className="flex items-center gap-1.5 text-xs text-zinc-400">
        <Link href="/inventario/traspasos" className="hover:text-zinc-300 transition-colors">Traspasos</Link>
        <span>/</span>
        <span className="text-white font-semibold">{trp.numero_traspaso}</span>
      </nav>

      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white font-mono">{trp.numero_traspaso}</h1>
          <p className="text-zinc-400 text-sm mt-0.5">
            <span className="font-mono text-amber-400">{trp.referencia}</span>
            {trp.descripcion && <span className="text-zinc-400 ml-2">— {trp.descripcion}</span>}
          </p>
        </div>
        <span className={`px-3 py-1.5 rounded-full text-sm font-semibold border ${ESTADO_STYLES[trp.estado] ?? 'bg-zinc-800 text-zinc-400 border-zinc-700'}`}>
          {trp.estado}
        </span>
      </div>

      {/* Timeline */}
      {trp.estado !== 'Cancelado' && (
        <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-5">
          <div className="flex items-center gap-0">
            {PASOS.map((paso, i) => {
              const idx      = ORDEN_ESTADO[paso.estado]
              const done     = idx < pasoActual
              const active   = idx === pasoActual
              const isLast   = i === PASOS.length - 1

              return (
                <div key={paso.estado} className="flex items-center flex-1">
                  <div className={`flex flex-col items-center flex-shrink-0 ${isLast ? '' : 'flex-1'}`}>
                    <div className={`w-9 h-9 rounded-full flex items-center justify-center text-base border-2 transition-colors ${
                      done   ? 'bg-green-500/20 border-green-500 text-green-400' :
                      active ? 'bg-amber-500/20 border-amber-500 text-amber-400 ring-2 ring-amber-500/30' :
                               'bg-zinc-900 border-zinc-700 text-zinc-400'
                    }`}>
                      {done ? '✓' : paso.icono}
                    </div>
                    <p className={`text-[10px] mt-1.5 text-center max-w-[70px] ${done ? 'text-green-400' : active ? 'text-amber-400 font-semibold' : 'text-zinc-400'}`}>
                      {paso.label}
                    </p>
                  </div>
                  {!isLast && (
                    <div className={`h-0.5 flex-1 mx-1 -mt-4 ${done ? 'bg-green-500/40' : 'bg-zinc-800'}`} />
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}

      <div className="grid grid-cols-3 gap-4">

        {/* ── Columna principal ── */}
        <div className="col-span-2 space-y-4">

          {/* Info del traspaso */}
          <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-5">
            <h2 className="text-sm font-semibold text-white mb-4">Detalle del Traspaso</h2>

            {/* Ruta visual */}
            <div className="flex items-center gap-4 bg-zinc-900 rounded-xl px-5 py-4 mb-5">
              <div className="text-center">
                <p className="text-[10px] text-zinc-400 uppercase tracking-widest mb-1">Origen</p>
                <p className="font-mono text-lg font-bold text-white">{trp.ubicacion_origen}</p>
              </div>
              <div className="flex-1 flex items-center gap-2">
                <div className="flex-1 h-px bg-zinc-700" />
                <div className="flex flex-col items-center">
                  <p className="text-2xl font-bold text-amber-400">{fmtNum(Number(trp.cantidad))}</p>
                  <p className="text-[10px] text-zinc-400 mt-0.5">unidades</p>
                </div>
                <div className="flex-1 h-px bg-zinc-700" />
              </div>
              <div className="text-center">
                <p className="text-[10px] text-zinc-400 uppercase tracking-widest mb-1">Destino</p>
                <p className="font-mono text-lg font-bold text-amber-400">{trp.ubicacion_destino}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-y-3 gap-x-6 text-sm">
              {[
                ['Número',         trp.numero_traspaso],
                ['Estado',         trp.estado],
                ['Referencia',     trp.referencia],
                ['Motivo',         trp.motivo ?? '—'],
                ['Solicitado por', trp.solicitado_por ?? '—'],
                ['Fecha creación', fmtFecha(trp.created_at)],
                ['Aprobado por',   trp.aprobado_por ?? '—'],
                ['Fecha aprobación', fmtFecha(trp.fecha_aprobacion)],
                ['Despachado por', trp.despachado_por ?? '—'],
                ['Fecha despacho', fmtFecha(trp.fecha_despacho)],
                ['Recibido por',   trp.recibido_por  ?? '—'],
                ['Fecha recepción',fmtFecha(trp.fecha_recepcion)],
              ].map(([label, val]) => (
                <div key={label}>
                  <p className="text-xs text-zinc-400">{label}</p>
                  <p className="text-white mt-0.5 text-sm">{val}</p>
                </div>
              ))}
            </div>

            {trp.observaciones && (
              <div className="mt-4 pt-4 border-t border-zinc-800">
                <p className="text-xs text-zinc-400">Observaciones</p>
                <p className="text-zinc-300 text-sm mt-1">{trp.observaciones}</p>
              </div>
            )}
          </div>

          {/* Movimientos generados */}
          {(movs ?? []).length > 0 && (
            <div className="bg-zinc-950 border border-zinc-800 rounded-xl overflow-hidden">
              <div className="p-4 border-b border-zinc-800">
                <h2 className="text-sm font-semibold text-white">Movimientos de inventario generados</h2>
              </div>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-zinc-800 text-[10px] text-zinc-400 uppercase tracking-widest">
                    <th className="px-4 py-2.5 text-left">Fecha</th>
                    <th className="px-4 py-2.5 text-left">Tipo</th>
                    <th className="px-4 py-2.5 text-right">Cantidad</th>
                    <th className="px-4 py-2.5 text-left">Origen → Destino</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/50">
                  {(movs ?? []).map((m: any) => (
                    <tr key={m.id_evento}>
                      <td className="px-4 py-2.5 text-xs text-zinc-400">{fmtFecha(m.fecha)}</td>
                      <td className="px-4 py-2.5">
                        <span className={`text-[10px] px-2 py-0.5 rounded-full border font-semibold ${
                          m.tipo_movimiento === 'SALIDA'   ? 'bg-red-500/20 text-red-400 border-red-500/30' :
                          m.tipo_movimiento === 'TRASLADO' ? 'bg-blue-500/20 text-blue-400 border-blue-500/30' :
                          'bg-green-500/20 text-green-400 border-green-500/30'
                        }`}>
                          {m.tipo_movimiento}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold">{fmtNum(Number(m.cantidad))}</td>
                      <td className="px-4 py-2.5 text-xs text-zinc-400">
                        {m.ubicacion_origen ?? '—'} → {m.ubicacion_destino ?? '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Stock actual */}
          {inv && (
            <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-4">
              <h2 className="text-sm font-semibold text-white mb-3">Stock actual — {trp.referencia}</h2>
              <div className="flex gap-6">
                <div>
                  <p className="text-xs text-zinc-400">Total</p>
                  <p className="text-2xl font-bold text-white">{fmtNum(Number(inv.cantidad_total ?? 0))}</p>
                </div>
                <div>
                  <p className="text-xs text-zinc-400">Disponible</p>
                  <p className={`text-2xl font-bold ${Number(inv.cantidad_disponible ?? 0) > 0 ? 'text-green-400' : 'text-red-400'}`}>
                    {fmtNum(Number(inv.cantidad_disponible ?? 0))}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* ── Panel lateral ── */}
        <div className="space-y-4">
          <AccionesTraspaso
            traspasoId={trp.id}
            estado={trp.estado}
            referencia={trp.referencia}
            cantidad={Number(trp.cantidad)}
          />
        </div>
      </div>
    </div>
  )
}
