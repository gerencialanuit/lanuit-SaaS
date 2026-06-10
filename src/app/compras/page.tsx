import { supabase } from '@/lib/supabase'
import ComprasTabla from '@/components/ComprasTabla'

export const revalidate = 30

export interface ComprasRow {
  referencia: string
  descripcion: string | null
  marca: string | null
  tipo_abastecimiento: string | null
  unidad_medida: string | null
  lead_time_dias: number | null
  moq: number | null
  stock_min: number | null
  stock_seguridad: number | null
  costo_unitario: number | null
  moneda: string | null
  stock_disponible: number
  stock_total: number
  demanda_fsm: number           // total demandado por FSMs aprobados
  cantidad_reservada: number    // ya cubierto por stock existente
  brecha: number                // lo que falta comprar para cubrir FSMs
  cantidad_sugerida: number     // brecha + stock_seguridad, respetando MOQ
  fecha_entrega_min: string | null
  fecha_limite_oc: string | null
  urgencia: string
  fsm_count: number
  fsm_numeros: string[]         // qué FSMs generan esta necesidad
  fsm_ids: string[]             // IDs de pedidos correspondientes a fsm_numeros
  proyectos_nombres: string[]   // nombres de proyectos asociados a los FSMs
}

export default async function ComprasPage() {

  // 1. Solo pedidos APROBADOS por abastecimiento (demanda confirmada y comprometida)
  // Premisa: solo compramos para cubrir demanda real aprobada, no especulativa
  const { data: pedidosAprobados } = await supabase
    .from('pedidos')
    .select('id, numero_fsm, fecha_planeada_entrega, nombre_proyecto, estado_abastecimiento')
    .eq('estado_abastecimiento', 'Aprobado')

  const pedidoIds = (pedidosAprobados ?? []).map((p: any) => p.id)
  const pedidoMap: Record<string, any> = {}
  ;(pedidosAprobados ?? []).forEach((p: any) => { pedidoMap[p.id] = p })

  // 2. Solo líneas con brecha real (PENDIENTE_COMPRA o PARCIAL)
  // Esto evita mostrar lo que ya fue reservado automáticamente al aprobar
  let lineasConBrecha: any[] = []
  if (pedidoIds.length > 0) {
    const { data } = await supabase
      .from('pedidos_detalle')
      .select('referencia, cantidad, cantidad_por_comprar, pedido_id, estado_linea')
      .in('pedido_id', pedidoIds)
      .in('estado_linea', ['PENDIENTE_COMPRA', 'PARCIAL', 'PENDIENTE'])
      // PENDIENTE incluye FSMs aprobados antes de la Fase 1 (migración)
    lineasConBrecha = data ?? []
  }

  // 3. Referencias con OC activa (Borrador / Enviada / Confirmada) → excluir de sugerencias
  // Evita duplicar órdenes de compra para la misma referencia
  const { data: ocActivasLineas } = await supabase
    .from('ordenes_compra_detalle')
    .select('referencia, ordenes_compra!inner(estado)')
    .in('ordenes_compra.estado', ['Borrador', 'Enviada', 'Confirmada'])

  const refsConOCActiva = new Set<string>(
    (ocActivasLineas ?? []).map((l: any) => l.referencia as string)
  )

  // 4. Inventario resumen
  const { data: inv } = await supabase
    .from('inventario_resumen')
    .select('referencia, cantidad_disponible, cantidad_total, cantidad_reservada')

  const invMap: Record<string, any> = {}
  ;(inv ?? []).forEach((r: any) => { invMap[r.referencia] = r })

  // 5. Maestro de productos
  const { data: productos } = await supabase
    .from('productos')
    .select('referencia, descripcion, marca, tipo_abastecimiento, unidad_medida, lead_time_dias, stock_min, stock_max, stock_seguridad, moq, costo_unitario, moneda')
    .eq('activo', true)

  const prodMap: Record<string, any> = {}
  ;(productos ?? []).forEach((p: any) => { prodMap[p.referencia] = p })

  // 6. Consolidar brecha real por referencia (solo lo que falta comprar)
  const hoyStr = new Date().toISOString().split('T')[0]

  const demandaMap: Record<string, {
    cantidad_total:    number   // total pedido en FSMs aprobados
    cantidad_reservada: number  // ya cubierto por stock
    brecha_total:      number   // lo que falta comprar
    pedido_ids:        Set<string>
    fsm_numeros:       Set<string>
    fsm_id_map:        Map<string, string>  // numero_fsm -> pedido_id
    fecha_entrega_min: string | null
    proyectos_nombres: Set<string>          // proyectos asociados a los FSMs
  }> = {}

  lineasConBrecha.forEach((l: any) => {
    const pedido = pedidoMap[l.pedido_id]
    if (!demandaMap[l.referencia]) {
      demandaMap[l.referencia] = {
        cantidad_total:    0,
        cantidad_reservada: 0,
        brecha_total:      0,
        pedido_ids:        new Set(),
        fsm_numeros:       new Set(),
        fsm_id_map:        new Map(),
        fecha_entrega_min: null,
        proyectos_nombres: new Set(),
      }
    }
    const d = demandaMap[l.referencia]
    d.cantidad_total     += Number(l.cantidad)
    d.cantidad_reservada += Number(l.cantidad) - Number(l.cantidad_por_comprar ?? l.cantidad)
    // Si tiene cantidad_por_comprar (Fase 1 activa), usar ese valor exacto
    // Si no (pedidos pre-Fase 1), usar la cantidad total como brecha
    d.brecha_total       += Number(l.cantidad_por_comprar ?? l.cantidad)
    d.pedido_ids.add(l.pedido_id)
    if (pedido?.numero_fsm) {
      d.fsm_numeros.add(pedido.numero_fsm)
      d.fsm_id_map.set(pedido.numero_fsm, l.pedido_id)
    }
    if (pedido?.nombre_proyecto) d.proyectos_nombres.add(pedido.nombre_proyecto)

    const fe = pedido?.fecha_planeada_entrega
    if (fe && fe >= hoyStr) {
      if (!d.fecha_entrega_min || fe < d.fecha_entrega_min) d.fecha_entrega_min = fe
    }
  })

  // 7. Construir filas del reporte
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0)
  const rows: ComprasRow[] = []
  const procesadas = new Set<string>()

  function calcUrgencia(fechaLimiteOC: string | null): string {
    if (!fechaLimiteOC) return 'NORMAL'
    const limite = new Date(fechaLimiteOC)
    const dias = Math.floor((limite.getTime() - hoy.getTime()) / 86400000)
    if (dias < 0) return 'VENCIDO'
    if (dias <= 7) return 'URGENTE'
    if (dias <= 30) return 'PRÓXIMO'
    return 'NORMAL'
  }

  function calcFechaLimiteOC(fechaEntregaMin: string | null, leadTime: number | null): string | null {
    if (!fechaEntregaMin || !leadTime) return null
    const f = new Date(fechaEntregaMin)
    f.setDate(f.getDate() - leadTime)
    return f.toISOString().split('T')[0]
  }

  // Filas por brecha real de FSMs aprobados
  // Premisa flujo de caja: compramos exactamente la brecha + stock_seguridad,
  // respetando MOQ, pero sin llenar hasta stock_max innecesariamente.
  Object.entries(demandaMap).forEach(([ref, demand]) => {
    if (demand.brecha_total <= 0) return  // ya cubierto completamente
    if (refsConOCActiva.has(ref)) return  // ya tiene OC activa, no duplicar
    const prod = prodMap[ref]
    const stockDisp = Number(invMap[ref]?.cantidad_disponible ?? 0)
    const stockMin  = prod?.stock_min !== null ? Number(prod?.stock_min) : null
    const stockSeg  = Number(prod?.stock_seguridad ?? 0)
    const moq       = Number(prod?.moq ?? 1)

    // Cantidad a comprar = MAX(brecha + stock_seguridad, MOQ)
    // NO llenamos hasta stock_max para no inmovilizar capital
    const cantSugerida = Math.max(demand.brecha_total + stockSeg, moq)

    const leadTime    = prod?.lead_time_dias ? Number(prod.lead_time_dias) : null
    const fechaLimOC  = calcFechaLimiteOC(demand.fecha_entrega_min, leadTime)
    let urgencia = calcUrgencia(fechaLimOC)
    if (stockMin !== null && stockDisp <= stockMin && urgencia === 'NORMAL') urgencia = 'STOCK BAJO'

    rows.push({
      referencia:          ref,
      descripcion:         prod?.descripcion ?? null,
      marca:               prod?.marca ?? null,
      tipo_abastecimiento: prod?.tipo_abastecimiento ?? null,
      unidad_medida:       prod?.unidad_medida ?? null,
      lead_time_dias:      prod?.lead_time_dias ?? null,
      moq:                 prod?.moq ?? null,
      stock_min:           prod?.stock_min ?? null,
      stock_seguridad:     prod?.stock_seguridad ?? null,
      costo_unitario:      prod?.costo_unitario ?? null,
      moneda:              prod?.moneda ?? null,
      stock_disponible:    stockDisp,
      stock_total:         Number(invMap[ref]?.cantidad_total ?? 0),
      demanda_fsm:         demand.cantidad_total,
      cantidad_reservada:  demand.cantidad_reservada,
      brecha:              demand.brecha_total,
      cantidad_sugerida:   cantSugerida,
      fecha_entrega_min:   demand.fecha_entrega_min,
      fecha_limite_oc:     fechaLimOC,
      urgencia,
      fsm_count:           demand.pedido_ids.size,
      fsm_numeros:         [...demand.fsm_numeros],
      fsm_ids:             [...demand.fsm_numeros].map(f => demand.fsm_id_map.get(f) ?? ''),
      proyectos_nombres:   [...demand.proyectos_nombres].filter(Boolean),
    })
    procesadas.add(ref)
  })

  // Filas solo por stock mínimo (sin demanda FSM activa, pero bajo mínimo)
  // Premisa: solo reponemos si hay necesidad de mantener el modelo de inventario
  // y el costo de rotura de stock supera el costo de inmovilizar el capital
  ;(productos ?? []).forEach((prod: any) => {
    if (procesadas.has(prod.referencia)) return
    if (refsConOCActiva.has(prod.referencia)) return  // ya tiene OC activa, no duplicar
    if (prod.stock_min === null) return
    const stockDisp = Number(invMap[prod.referencia]?.cantidad_disponible ?? 0)
    if (stockDisp > Number(prod.stock_min)) return
    const moq      = Number(prod.moq ?? 1)
    const stockSeg = Number(prod.stock_seguridad ?? 0)
    // Solo compramos hasta stock_min + seguridad, no hasta stock_max
    const deficit  = Number(prod.stock_min) - stockDisp + stockSeg
    rows.push({
      referencia:          prod.referencia,
      descripcion:         prod.descripcion,
      marca:               prod.marca,
      tipo_abastecimiento: prod.tipo_abastecimiento,
      unidad_medida:       prod.unidad_medida,
      lead_time_dias:      prod.lead_time_dias,
      moq:                 prod.moq,
      stock_min:           prod.stock_min,
      stock_seguridad:     prod.stock_seguridad,
      costo_unitario:      prod.costo_unitario,
      moneda:              prod.moneda,
      stock_disponible:    stockDisp,
      stock_total:         Number(invMap[prod.referencia]?.cantidad_total ?? 0),
      demanda_fsm:         0,
      cantidad_reservada:  0,
      brecha:              0,
      cantidad_sugerida:   Math.max(deficit, moq),
      fecha_entrega_min:   null,
      fecha_limite_oc:     null,
      urgencia:            'STOCK BAJO',
      fsm_count:           0,
      fsm_numeros:         [],
      fsm_ids:             [],
      proyectos_nombres:   [],
    })
  })

  // Ordenar por prioridad de urgencia
  const orden: Record<string, number> = { VENCIDO: 0, URGENTE: 1, 'PRÓXIMO': 2, 'STOCK BAJO': 3, NORMAL: 4 }
  rows.sort((a, b) => (orden[a.urgencia] ?? 5) - (orden[b.urgencia] ?? 5) || a.referencia.localeCompare(b.referencia))

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-end">
        <a href="/compras/ordenes"
          className="px-5 py-2.5 rounded-lg bg-green-600 hover:bg-green-500 text-white font-semibold text-sm transition-colors">
          📦 Ver Órdenes de Compra
        </a>
      </div>

      <ComprasTabla rows={rows} />
    </div>
  )
}
