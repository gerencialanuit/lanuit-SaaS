import { supabase } from '@/lib/supabase'
import { crearReserva } from '@/app/actions'
import FechaHoyInput from '@/components/FechaHoyInput'
import ReservasPanel from '@/components/ReservasPanel'

export const revalidate = 0

export default async function ReservasPage() {
  const [
    { data: reservas },
    { data: productos },
    { data: proyectos },
    { data: pedidos },
    { data: prereservasBase },
  ] = await Promise.all([
    supabase.from('reservas').select('*').order('created_at', { ascending: false }),
    supabase.from('productos').select('referencia,descripcion').eq('activo', true),
    supabase.from('proyectos').select('id_proyecto,nombre').eq('activo', true),
    supabase
      .from('pedidos')
      .select('id,numero_fsm,nombre_proyecto')
      .in('estado', ['Pendiente', 'En proceso'])
      .order('created_at', { ascending: false }),
    supabase
      .from('prereservas_cotizacion')
      .select('id, cotizacion_id, cotizacion_numero, referencia, cantidad, estado, created_at')
      .in('estado', ['ACTIVA', 'CONFIRMADA'])
      .order('created_at', { ascending: false }),
  ])

  // Enriquecer prereservas con datos de cotización y cliente (join manual)
  const cotIds = [...new Set((prereservasBase ?? []).map(p => p.cotizacion_id).filter(Boolean))]
  let cotMap: Record<string, { numero_cotizacion: string | null; nombre_proyecto: string | null; comercial_solicita: string | null; cliente_id: string | null }> = {}
  if (cotIds.length > 0) {
    const { data: cotizaciones } = await supabase
      .from('cotizaciones')
      .select('id, numero_cotizacion, nombre_proyecto, comercial_solicita, cliente_id')
      .in('id', cotIds)
    ;(cotizaciones ?? []).forEach(c => { cotMap[c.id] = c })
  }

  const clienteIds = [...new Set(Object.values(cotMap).map(c => c.cliente_id).filter(Boolean))]
  let clienteMap: Record<string, string> = {}
  if (clienteIds.length > 0) {
    const { data: terceros } = await supabase
      .from('terceros')
      .select('id, nombre')
      .in('id', clienteIds)
    ;(terceros ?? []).forEach(t => { clienteMap[t.id] = t.nombre })
  }

  const prereservasRaw = (prereservasBase ?? []).map(p => ({
    ...p,
    cotizacion: cotMap[p.cotizacion_id]
      ? {
          numero_cotizacion:  cotMap[p.cotizacion_id].numero_cotizacion,
          nombre_proyecto:    cotMap[p.cotizacion_id].nombre_proyecto,
          comercial_solicita: cotMap[p.cotizacion_id].comercial_solicita,
          cliente: cotMap[p.cotizacion_id].cliente_id
            ? { nombre: clienteMap[cotMap[p.cotizacion_id].cliente_id!] ?? '—' }
            : null,
        }
      : null,
  }))

  // Mapa FSM id → numero_fsm
  const fsmMap: Record<string, string> = {}
  ;(pedidos ?? []).forEach(p => { fsmMap[p.id] = p.numero_fsm })

  // Formulario nueva reserva FSM (server component JSX, pasado como slot)
  const formSlot = (
    <>
      <h2 className="text-base font-semibold text-white mb-4">Nueva reserva</h2>
      <form action={crearReserva} className="space-y-3">
        <div>
          <label className="text-xs text-zinc-400 mb-1 block">Producto *</label>
          <select name="producto" required
            className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white">
            <option value="">Seleccionar producto…</option>
            {(productos ?? []).map(p => (
              <option key={p.referencia} value={p.referencia}>{p.referencia} — {p.descripcion}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="text-xs text-zinc-400 mb-1 block">Descripción</label>
          <input name="descripcion" type="text" placeholder="Descripción opcional"
            className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white" />
        </div>

        <div>
          <label className="text-xs text-zinc-400 mb-1 block">Cantidad *</label>
          <input name="cantidad" type="number" step="any" min="0.001" required
            className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white" />
        </div>

        <div>
          <label className="text-xs text-zinc-400 mb-1 block">
            Pedido FSM <span className="text-zinc-500">(opcional)</span>
          </label>
          <select name="pedido_id"
            className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white">
            <option value="">— Para inventario general —</option>
            {(pedidos ?? []).map(p => (
              <option key={p.id} value={p.id}>{p.numero_fsm} — {p.nombre_proyecto}</option>
            ))}
          </select>
          <p className="text-xs text-zinc-500 mt-1">Si es para un pedido específico, selecciónalo aquí</p>
        </div>

        <div>
          <label className="text-xs text-zinc-400 mb-1 block">Proyecto</label>
          <select name="proyecto"
            className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white">
            <option value="">— ninguno —</option>
            {(proyectos ?? []).map(p => (
              <option key={p.id_proyecto} value={p.id_proyecto}>{p.id_proyecto} — {p.nombre}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="text-xs text-zinc-400 mb-1 block">Fecha</label>
          <FechaHoyInput name="fecha"
            className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white" />
        </div>

        <div>
          <label className="text-xs text-zinc-400 mb-1 block">Observaciones</label>
          <textarea name="context" rows={2}
            className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white resize-none" />
        </div>

        <button type="submit"
          className="w-full bg-amber-500 hover:bg-amber-400 text-gray-900 font-semibold rounded-lg py-2 text-sm transition-colors">
          Crear reserva
        </button>
      </form>
    </>
  )

  return (
    <ReservasPanel
      reservasFSM={reservas ?? []}
      prereservas={(prereservasRaw ?? []) as any}
      fsmMap={fsmMap}
      formSlot={formSlot}
    />
  )
}
