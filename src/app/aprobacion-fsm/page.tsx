import { supabase } from '@/lib/supabase'
import AprobacionFSMTabla from '@/components/AprobacionFSMTabla'
export const revalidate = 0

export default async function AprobacionFSMPage() {
  // Pedidos pendientes de aprobación por abastecimiento
  const { data: pedidos } = await supabase
    .from('pedidos')
    .select('id, numero_fsm, nombre_proyecto, cotizacion_id, comercial_solicita, fecha_solicitud, fecha_planeada_entrega, estado, estado_abastecimiento, created_at')
    .eq('estado_abastecimiento', 'Pendiente Aprobación')
    .order('created_at', { ascending: false })

  const ids = (pedidos ?? []).map(p => p.id)

  // Subtotales y cliente desde cotizaciones
  const cotizacionIds = [...new Set(
    (pedidos ?? []).map(p => p.cotizacion_id).filter((id): id is string => !!id)
  )]

  let subtotalBrutoMap:    Record<string, number> = {}
  let descuentoPctMap:     Record<string, number> = {}
  let clienteByCotizacion: Record<string, string> = {}

  if (cotizacionIds.length > 0) {
    // Subtotales brutos desde líneas de detalle
    const { data: detalle } = await supabase
      .from('cotizaciones_detalle')
      .select('cotizacion_id, valor_subtotal, cantidad, precio_unitario, descuento_pct')
      .in('cotizacion_id', cotizacionIds)

    ;(detalle ?? []).forEach(l => {
      const valor = l.valor_subtotal != null
        ? Number(l.valor_subtotal)
        : Number(l.cantidad ?? 1) * Number(l.precio_unitario ?? 0) * (1 - Number(l.descuento_pct ?? 0) / 100)
      subtotalBrutoMap[l.cotizacion_id] = (subtotalBrutoMap[l.cotizacion_id] ?? 0) + valor
    })

    // Cliente y descuento global por cotización — manual join para evitar PGRST200
    const { data: cots } = await supabase
      .from('cotizaciones')
      .select('id, cliente_id, descuento_pct')
      .in('id', cotizacionIds)

    const clienteIds = [...new Set(
      (cots ?? []).map(c => c.cliente_id).filter((id): id is string => !!id)
    )]

    let terceroMap: Record<string, string> = {}
    if (clienteIds.length > 0) {
      const { data: terceros } = await supabase
        .from('terceros')
        .select('id, nombre')
        .in('id', clienteIds)
      ;(terceros ?? []).forEach(t => { terceroMap[t.id] = t.nombre })
    }

    ;(cots ?? []).forEach(c => {
      clienteByCotizacion[c.id] = c.cliente_id ? (terceroMap[c.cliente_id] ?? 'Sin cliente') : 'Sin cliente'
      descuentoPctMap[c.id]     = Math.min(Math.max(Number(c.descuento_pct ?? 0), 0), 100)
    })
  }

  // Subtotal neto = bruto aplicando descuento global de la cotización
  const subtotalByCotizacion: Record<string, number> = {}
  for (const cid of cotizacionIds) {
    const bruto   = subtotalBrutoMap[cid] ?? 0
    const descPct = descuentoPctMap[cid]  ?? 0
    subtotalByCotizacion[cid] = bruto * (1 - descPct / 100)
  }

  // Cantidad de líneas por pedido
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

  // Enriquecer pedidos
  const pedidosEnriquecidos = (pedidos ?? []).map(p => ({
    id:                      p.id,
    numero_fsm:              p.numero_fsm,
    nombre_proyecto:         p.nombre_proyecto,
    cotizacion_id:           p.cotizacion_id ?? null,
    comercial_solicita:      p.comercial_solicita ?? null,
    cliente_nombre:          p.cotizacion_id ? (clienteByCotizacion[p.cotizacion_id] ?? 'Sin cliente') : 'Sin cliente',
    fecha_solicitud:         p.fecha_solicitud ?? null,
    fecha_planeada_entrega:  p.fecha_planeada_entrega ?? null,
    refs:                    lineasMap[p.id] ?? 0,
    subtotal:                p.cotizacion_id ? (subtotalByCotizacion[p.cotizacion_id] ?? 0) : 0,
    estado:                  p.estado ?? 'Pendiente',
  }))

  return (
    <div className="space-y-5">
      <AprobacionFSMTabla pedidos={pedidosEnriquecidos} />
    </div>
  )
}
