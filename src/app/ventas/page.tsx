import { supabase } from '@/lib/supabase'
import PedidosTabla from '@/components/PedidosTabla'
import { type LineaLlenado } from '@/components/LlenadoFSMTabla'
export const revalidate = 30

export default async function VentasPage() {
  // Pedidos + cotizacion_id para cruzar subtotales y cliente
  const { data: pedidos } = await supabase
    .from('pedidos')
    .select('id, numero_fsm, nombre_proyecto, cotizacion_id, comercial_solicita, fecha_solicitud, fecha_planeada_entrega, estado, estado_abastecimiento, created_at')
    .order('created_at', { ascending: false })

  const ids = (pedidos ?? []).map(p => p.id)

  // Cantidad de referencias por pedido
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

  // Subtotales desde cotizaciones_detalle, cruzando por cotizacion_id
  const cotizacionIds = [...new Set((pedidos ?? []).map(p => p.cotizacion_id).filter(Boolean))] as string[]
  let subtotalBrutoMap:    Record<string, number> = {}
  let clienteByCotizacion: Record<string, string> = {}
  let numeroCotizacionMap: Record<string, string> = {}
  let descuentoPctMap:     Record<string, number> = {}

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

    // Cliente, número y descuento global de la cotización
    const { data: cots } = await supabase
      .from('cotizaciones')
      .select('id, numero_cotizacion, descuento_pct, cliente:terceros(nombre)')
      .in('id', cotizacionIds)

    ;(cots ?? []).forEach((c: any) => {
      clienteByCotizacion[c.id] = c.cliente?.nombre ?? 'Sin cliente'
      numeroCotizacionMap[c.id] = c.numero_cotizacion ?? null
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

  // ── Estado OC por FSM ───────────────────────────────────────────────────────
  // ordenes_compra_detalle.fsm_numeros[] cruza con pedido.numero_fsm
  const OC_PRIORITY = ['Borrador', 'Enviada', 'Confirmada', 'Recibida']
  let ocEstadoMap: Record<string, { estado: string; count: number }> = {}

  {
    const { data: ocDet } = await supabase
      .from('ordenes_compra_detalle')
      .select('orden_compra_id, fsm_numeros')

    const ocIds = [...new Set((ocDet ?? []).map((l: any) => l.orden_compra_id).filter(Boolean))] as string[]

    if (ocIds.length > 0) {
      const { data: ocs } = await supabase
        .from('ordenes_compra')
        .select('id, estado')
        .in('id', ocIds)
        .not('estado', 'eq', 'Cancelada')

      const ocLookup: Record<string, string> = {}
      ;(ocs ?? []).forEach((o: any) => { ocLookup[o.id] = o.estado })

      // fsmNum → Map<ocId, estado> (dedup por OC)
      const fsmToOCs: Record<string, Map<string, string>> = {}
      ;(ocDet ?? []).forEach((l: any) => {
        const est = ocLookup[l.orden_compra_id]
        if (!est) return
        ;(l.fsm_numeros ?? []).forEach((fsmNum: string) => {
          if (!fsmToOCs[fsmNum]) fsmToOCs[fsmNum] = new Map()
          fsmToOCs[fsmNum].set(l.orden_compra_id, est)
        })
      })

      for (const [fsmNum, ocMap] of Object.entries(fsmToOCs)) {
        const estados = [...new Set(ocMap.values())]
        const estado  = OC_PRIORITY.find(s => estados.includes(s)) ?? estados[0]
        ocEstadoMap[fsmNum] = { estado, count: ocMap.size }
      }
    }
  }

  // ── Estado Despacho por FSM ──────────────────────────────────────────────────
  const DESP_PRIORITY = ['Preparando', 'Despachado', 'Entregado']
  let despachoEstadoMap: Record<string, { estado: string; count: number }> = {}

  if (ids.length > 0) {
    const { data: despsFSM } = await supabase
      .from('despachos')
      .select('pedido_id, estado')
      .in('pedido_id', ids)
      .not('estado', 'eq', 'Cancelado')

    const despMap: Record<string, string[]> = {}
    ;(despsFSM ?? []).forEach((d: any) => {
      if (!despMap[d.pedido_id]) despMap[d.pedido_id] = []
      despMap[d.pedido_id].push(d.estado)
    })

    for (const [pedidoId, estados] of Object.entries(despMap)) {
      const estado = DESP_PRIORITY.find(s => estados.includes(s)) ?? estados[0]
      despachoEstadoMap[pedidoId] = { estado, count: estados.length }
    }
  }

  // ── Enriquecer pedidos ───────────────────────────────────────────────────────
  const pedidosEnriquecidos = (pedidos ?? []).map(p => ({
    id:                 p.id,
    numero_fsm:         p.numero_fsm,
    nombre_proyecto:    p.nombre_proyecto,
    numero_cotizacion:      p.cotizacion_id ? (numeroCotizacionMap[p.cotizacion_id] ?? null) : null,
    cotizacion_id:          p.cotizacion_id ?? null,
    comercial_solicita:     p.comercial_solicita ?? '',
    fecha_solicitud:        p.fecha_solicitud ?? null,
    fecha_planeada_entrega: p.fecha_planeada_entrega ?? null,
    estado:               p.estado ?? 'Pendiente',
    estado_abastecimiento: p.estado_abastecimiento ?? null,
    refs:               lineasMap[p.id] ?? 0,
    subtotal:           p.cotizacion_id ? (subtotalByCotizacion[p.cotizacion_id] ?? 0) : 0,
    cliente_nombre:     p.cotizacion_id ? (clienteByCotizacion[p.cotizacion_id] ?? 'Sin cliente') : 'Sin cliente',
    // Estado OC vinculada (más pendiente)
    estado_oc:       ocEstadoMap[p.numero_fsm]?.estado  ?? null,
    oc_count:        ocEstadoMap[p.numero_fsm]?.count   ?? 0,
    // Estado despacho más activo
    estado_despacho: despachoEstadoMap[p.id]?.estado ?? null,
    despacho_count:  despachoEstadoMap[p.id]?.count  ?? 0,
  }))

  // KPIs
  const total       = pedidosEnriquecidos.length
  const pendientes  = pedidosEnriquecidos.filter(p => p.estado === 'Pendiente').length
  const enProceso   = pedidosEnriquecidos.filter(p => p.estado === 'En proceso').length
  const completados = pedidosEnriquecidos.filter(p => p.estado === 'Completado').length

  // ── Explosión de líneas para pestaña "Estado Llenado FSM" ─────────────────
  // Solo FSMs APROBADOS — demanda confirmada y con estado de llenado procesado
  const pedidosAprobados = pedidosEnriquecidos.filter(p => p.estado_abastecimiento === 'Aprobado')
  const idsAprobados     = pedidosAprobados.map(p => p.id)

  let lineasLlenado: LineaLlenado[] = []

  if (idsAprobados.length > 0) {
    // Líneas de pedidos aprobados con campos de abastecimiento
    const { data: lineasDet } = await supabase
      .from('pedidos_detalle')
      .select('id, pedido_id, lineal, referencia, descripcion, marca, unidad_medida, cantidad, orden, estado_linea, cantidad_reservada, cantidad_por_comprar')
      .in('pedido_id', idsAprobados)
      .order('pedido_id')
      .order('lineal',  { ascending: true, nullsFirst: false })
      .order('orden',   { ascending: true })

    // Precios por línea desde cotizaciones_detalle (cotizacion_id + referencia)
    // Mapa: cotizacion_id → referencia → precio_unitario_neto
    const cotIdsAprobados = [...new Set(pedidosAprobados.map(p => p.cotizacion_id).filter(Boolean))] as string[]
    let preciosMap: Record<string, Record<string, number>> = {}

    if (cotIdsAprobados.length > 0) {
      const { data: cotDet } = await supabase
        .from('cotizaciones_detalle')
        .select('cotizacion_id, referencia, precio_unitario, descuento_pct')
        .in('cotizacion_id', cotIdsAprobados)

      ;(cotDet ?? []).forEach(d => {
        if (!preciosMap[d.cotizacion_id]) preciosMap[d.cotizacion_id] = {}
        const pu  = Number(d.precio_unitario ?? 0)
        const dsc = Number(d.descuento_pct ?? 0)
        preciosMap[d.cotizacion_id][d.referencia] = pu * (1 - dsc / 100)
      })
    }

    // Mapa rápido pedido → datos enriquecidos
    const pedidoLookup: Record<string, typeof pedidosAprobados[0]> = {}
    pedidosAprobados.forEach(p => { pedidoLookup[p.id] = p })

    // Asignar número de línea consecutivo por FSM
    const contadorLinea: Record<string, number> = {}

    lineasLlenado = (lineasDet ?? []).map(l => {
      contadorLinea[l.pedido_id] = (contadorLinea[l.pedido_id] ?? 0) + 1
      const pedido      = pedidoLookup[l.pedido_id]
      const cotId       = pedido?.cotizacion_id ?? null
      const precioUnit  = cotId ? (preciosMap[cotId]?.[l.referencia] ?? 0) : 0
      const cantidad    = Number(l.cantidad)
      const subtotal    = precioUnit * cantidad
      const cantRes     = Number(l.cantidad_reservada ?? 0)
      const cantComp    = Number(l.cantidad_por_comprar ?? cantidad)
      const estadoLinea = l.estado_linea ?? 'PENDIENTE'
      const pctLlenado  = cantidad > 0 ? Math.round((cantRes / cantidad) * 100) : 0

      return {
        fsm_id:                 l.pedido_id,
        numero_fsm:             pedido?.numero_fsm             ?? '',
        nombre_proyecto:        pedido?.nombre_proyecto        ?? '',
        cliente_nombre:         pedido?.cliente_nombre         ?? 'Sin cliente',
        cotizacion_id:          cotId,
        numero_cotizacion:      pedido?.numero_cotizacion      ?? null,
        comercial_solicita:     pedido?.comercial_solicita     ?? '',
        fecha_solicitud:        pedido?.fecha_solicitud        ?? null,
        fecha_planeada_entrega: pedido?.fecha_planeada_entrega ?? null,
        numero_linea:           contadorLinea[l.pedido_id],
        lineal:                 l.lineal,
        referencia:             l.referencia,
        descripcion:            l.descripcion,
        marca:                  l.marca,
        unidad_medida:          l.unidad_medida,
        cantidad,
        precio_unitario:        precioUnit,
        subtotal_linea:         subtotal,
        estado_linea:           estadoLinea,
        cantidad_reservada:     cantRes,
        cantidad_por_comprar:   cantComp,
        pct_llenado:            pctLlenado,
      } satisfies LineaLlenado
    })
  }

  return (
    <PedidosTabla
      pedidos={pedidosEnriquecidos}
      total={total}
      pendientes={pendientes}
      enProceso={enProceso}
      completados={completados}
      lineasLlenado={lineasLlenado}
    />
  )
}
