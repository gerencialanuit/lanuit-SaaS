import { supabase } from '@/lib/supabase'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import DespachoForm from '@/components/DespachoForm'

export default async function NuevoDespachoPage({
  searchParams,
}: {
  searchParams: Promise<{ fsm?: string }>
}) {
  const { fsm: pedidoId } = await searchParams
  if (!pedidoId) return notFound()

  // Datos del FSM
  const { data: pedido } = await supabase
    .from('pedidos')
    .select('id, numero_fsm, nombre_proyecto, estado')
    .eq('id', pedidoId)
    .single()

  if (!pedido) return notFound()

  // Líneas RESERVADO del FSM (solo estas se pueden despachar)
  const { data: lineas } = await supabase
    .from('pedidos_detalle')
    .select('id, referencia, descripcion, cantidad, estado_linea, cantidad_reservada')
    .eq('pedido_id', pedidoId)
    .in('estado_linea', ['RESERVADO', 'PARCIAL'])
    .order('lineal', { ascending: true, nullsFirst: false })
    .order('orden')

  // Intentar obtener ubicación de cada línea desde la reserva activa
  const referencias = [...new Set((lineas ?? []).map(l => l.referencia))]
  let ubicMap: Record<string, string | null> = {}
  if (referencias.length > 0) {
    const { data: reservas } = await supabase
      .from('reservas')
      .select('producto, context')
      .eq('pedido_id', pedidoId)
      .eq('estado', 'ACTIVA')
      .in('producto', referencias)
    // context puede tener info de ubicación si se guardó, si no null
    ;(reservas ?? []).forEach((r: any) => { ubicMap[r.producto] = null })
  }

  const lineasEnriquecidas = (lineas ?? []).map(l => ({
    id:              l.id,
    referencia:      l.referencia,
    descripcion:     l.descripcion,
    cantidad:        Number(l.cantidad_reservada ?? l.cantidad),
    estado_linea:    l.estado_linea,
    ubicacion_origen: ubicMap[l.referencia] ?? null,
  }))

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      {/* Breadcrumb */}
      <div className="flex items-center justify-between">
        <nav className="flex items-center gap-1.5 text-xs text-zinc-600">
          <Link href="/ventas/despachos" className="hover:text-zinc-400 transition-colors">Despachos</Link>
          <span>/</span>
          <span className="text-zinc-400 font-semibold">Nuevo Despacho</span>
        </nav>
        <Link href={`/ventas/pedidos/${pedidoId}`}
          className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-500 hover:text-zinc-300 text-xs font-semibold transition-colors">
          ← Volver a FSM
        </Link>
      </div>

      <div>
        <h1 className="text-xl font-bold text-white">Nuevo Despacho</h1>
        <p className="text-zinc-500 text-sm mt-0.5">Selecciona las líneas a despachar desde bodega</p>
      </div>

      <DespachoForm
        pedidoId={pedido.id}
        numeroFSM={pedido.numero_fsm}
        nombreProyecto={pedido.nombre_proyecto}
        lineas={lineasEnriquecidas}
      />
    </div>
  )
}
