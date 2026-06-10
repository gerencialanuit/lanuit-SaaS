'use server'
import { supabase } from '@/lib/supabase'
import { revalidatePath } from 'next/cache'

function genId(prefix: string) {
  const fecha = new Date().toISOString().slice(0, 10).replace(/-/g, '')
  const rand  = Math.random().toString(36).substr(2, 4).toUpperCase()
  return `${prefix}-${fecha}-${rand}`
}

function txt(fd: FormData, k: string) {
  const v = (fd.get(k) as string || '').trim()
  return v || null
}

// ── MOVIMIENTOS
export async function crearMovimiento(formData: FormData) {
  const cantidad = parseFloat(formData.get('cantidad') as string)
  if (!cantidad || cantidad <= 0) throw new Error('Cantidad inválida')

  const { error } = await supabase.from('movimientos').insert({
    id_evento:         genId('MOV'),
    fecha:             txt(formData, 'fecha'),
    tipo_movimiento:   txt(formData, 'tipo_movimiento'),
    referencia:        txt(formData, 'referencia'),
    cantidad,
    ubicacion_origen:  txt(formData, 'ubicacion_origen'),
    ubicacion_destino: txt(formData, 'ubicacion_destino'),
    proyecto_id:       txt(formData, 'proyecto_id'),
    context:           txt(formData, 'context'),
    usuario:           'sistema',
  })
  if (error) throw new Error(error.message)
  revalidatePath('/movimientos')
}

// ── PRE-RESERVAS DE COTIZACIÓN ────────────────────────────────────────────────
//
// Una pre-reserva bloquea inventario disponible cuando una cotización entra en
// estados activos (Enviada, Por Aprobar Financiera, Aprobada Pendiente Anticipo,
// Ajustada, En Ajuste, Aprobada).
//
// inventario_resumen es una VISTA (no tabla), por lo que no puede recibir columnas.
// El disponible real se computa dinámicamente:
//   disponible_real = cantidad_disponible
//                     - SUM(prereservas_cotizacion ACTIVAS de otras cotizaciones)
//
// Al liberar (Rechazada / Vencida) → las filas pasan a LIBERADA.
// Al convertir FSM → las prereservas pasan a CONVERTIDA + se insertan en `reservas`.

const ESTADOS_CON_PRERESERVA = new Set([
  'Enviada',
  'Por Aprobar Financiera',
  'Aprobada Pendiente Anticipo',
  'Ajustada',
  'En Ajuste',
  'Aprobada',
])

const ESTADOS_LIBERAR_PRERESERVA = new Set(['Rechazada', 'Vencida'])

/**
 * Aplica (o refresca) las pre-reservas de una cotización.
 * 1. Marca como LIBERADA las prereservas ACTIVAS existentes de esta cotización.
 * 2. Re-lee las líneas actuales.
 * 3. Para cada referencia: disponible_real = disponible - prereservado por OTRAS cotizaciones.
 * 4. Inserta nuevas prereservas por min(cantidad_cotizada, disponible_real).
 */
async function aplicarPrereservaCotizacion(cotizacionId: string): Promise<void> {
  if (!cotizacionId) return

  // Meta de la cotización para trazabilidad
  const { data: cot } = await supabase
    .from('cotizaciones')
    .select('numero_cotizacion')
    .eq('id', cotizacionId)
    .single()
  const cotNumero = cot?.numero_cotizacion ?? cotizacionId

  // 1. Liberar prereservas ACTIVAS actuales de esta cotización
  await _liberarPrereservasInterno(cotizacionId)

  // 2. Solo líneas marcadas con prereserva = true
  const { data: lineas, error: errLineas } = await supabase
    .from('cotizaciones_detalle')
    .select('referencia, cantidad')
    .eq('cotizacion_id', cotizacionId)
    .eq('prereserva', true)
    .not('referencia', 'is', null)

  if (errLineas) {
    console.error('[prereserva] Error leyendo líneas:', errLineas.message)
    return
  }
  if (!lineas || lineas.length === 0) {
    console.log('[prereserva] Sin líneas para cotización', cotizacionId)
    return
  }

  const cantPorRef: Record<string, number> = {}
  for (const l of lineas) {
    if (!l.referencia) continue
    cantPorRef[l.referencia] = (cantPorRef[l.referencia] ?? 0) + Number(l.cantidad)
  }
  const referencias = Object.keys(cantPorRef)
  if (referencias.length === 0) return

  // 3. Stock disponible de la vista inventario_resumen
  const { data: stocks, error: errStocks } = await supabase
    .from('inventario_resumen')
    .select('referencia, cantidad_disponible')
    .in('referencia', referencias)

  if (errStocks) console.error('[prereserva] Error leyendo inventario_resumen:', errStocks.message)

  const stockMap: Record<string, number> = {}
  for (const s of stocks ?? []) stockMap[s.referencia] = Number(s.cantidad_disponible ?? 0)

  // 4. Prereservado activo por OTRAS cotizaciones (para no doble-contar)
  const { data: otrasPrereservas, error: errOtras } = await supabase
    .from('prereservas_cotizacion')
    .select('referencia, cantidad')
    .in('referencia', referencias)
    .in('estado', ['ACTIVA', 'CONFIRMADA'])
    .neq('cotizacion_id', cotizacionId)

  if (errOtras) console.error('[prereserva] Error leyendo otras prereservas:', errOtras.message)

  const prereservadoOtras: Record<string, number> = {}
  for (const p of otrasPrereservas ?? []) {
    prereservadoOtras[p.referencia] = (prereservadoOtras[p.referencia] ?? 0) + Number(p.cantidad)
  }

  // 5. Calcular y construir nuevas prereservas
  const insertPrereservas: object[] = []
  for (const [ref, cantCot] of Object.entries(cantPorRef)) {
    const disponible     = stockMap[ref] ?? 0
    const yaOcupado      = prereservadoOtras[ref] ?? 0
    const disponibleReal = Math.max(disponible - yaOcupado, 0)
    // Si no hay stock disponible, igual registrar la prereserva con cantidad 0
    // para indicar que está pendiente de stock
    const prereservar    = Math.min(cantCot, Math.max(disponibleReal, 0))
    if (prereservar <= 0) {
      console.log(`[prereserva] ${ref}: disponible=${disponible} yaOcupado=${yaOcupado} → sin stock para prereservar`)
      continue
    }
    console.log(`[prereserva] ${ref}: cantCot=${cantCot} disponible=${disponible} yaOcupado=${yaOcupado} → prereservando ${prereservar}`)
    insertPrereservas.push({
      cotizacion_id:     cotizacionId,
      cotizacion_numero: cotNumero,
      referencia:        ref,
      cantidad:          prereservar,
      estado:            'ACTIVA',
    })
  }

  if (insertPrereservas.length > 0) {
    const { error: errIns } = await supabase.from('prereservas_cotizacion').insert(insertPrereservas)
    if (errIns) console.error('[prereserva] Error insertando prereservas:', errIns.message, errIns.details, errIns.hint)
    else console.log(`[prereserva] ${insertPrereservas.length} prereservas insertadas para cotización ${cotNumero}`)
  } else {
    console.log('[prereserva] Ninguna prereserva a insertar (sin stock disponible)')
  }
}

/** Marca como LIBERADA todas las prereservas ACTIVAS/CONFIRMADAS de una cotización. */
async function _liberarPrereservasInterno(cotizacionId: string): Promise<void> {
  await supabase
    .from('prereservas_cotizacion')
    .update({ estado: 'LIBERADA', updated_at: new Date().toISOString() })
    .eq('cotizacion_id', cotizacionId)
    .in('estado', ['ACTIVA', 'CONFIRMADA'])
}

/** Exportable: liberar prereservas al pasar a Rechazada o Vencida. */
async function liberarPrereservaCotizacion(cotizacionId: string): Promise<void> {
  await _liberarPrereservasInterno(cotizacionId)
}

/**
 * Convierte prereservas ACTIVAS en reservas FSM reales (tabla `reservas`).
 * Las prereservas pasan a CONVERTIDA. El disponible_real no cambia porque
 * la prereserva desaparece del cómputo pero la reserva FSM lo ocupa.
 */
async function convertirPrereservaARealReserva(
  cotizacionId: string,
  cotizacionNumero: string,
  nombreProyecto: string,
): Promise<void> {
  const { data: activas } = await supabase
    .from('prereservas_cotizacion')
    .select('referencia, cantidad')
    .eq('cotizacion_id', cotizacionId)
    .eq('estado', 'ACTIVA')

  if (!activas || activas.length === 0) return

  const hoy = new Date().toISOString().slice(0, 10)
  const nuevasReservas = activas.map(p => ({
    id_reserva:  genId('RES'),
    proyecto:    nombreProyecto,
    producto:    p.referencia,
    descripcion: `Cotización ${cotizacionNumero}`,
    cantidad:    p.cantidad,
    estado:      'ACTIVA',
    fecha:       hoy,
    context:     `prereserva:${cotizacionId}`,
  }))
  await supabase.from('reservas').insert(nuevasReservas)

  // Marcar prereservas como CONVERTIDA
  await supabase
    .from('prereservas_cotizacion')
    .update({ estado: 'CONVERTIDA', updated_at: new Date().toISOString() })
    .eq('cotizacion_id', cotizacionId)
    .eq('estado', 'ACTIVA')
}

// ── RESERVAS
export async function crearReserva(formData: FormData) {
  const cantidad = parseFloat(formData.get('cantidad') as string)
  if (!cantidad || cantidad <= 0) throw new Error('Cantidad inválida')

  const { error } = await supabase.from('reservas').insert({
    id_reserva:  genId('RES'),
    proyecto:    txt(formData, 'proyecto'),
    producto:    txt(formData, 'producto'),
    descripcion: txt(formData, 'descripcion'),
    cantidad,
    estado:      'ACTIVA',
    fecha:       txt(formData, 'fecha'),
    context:     txt(formData, 'context'),
    pedido_id:   txt(formData, 'pedido_id'),
  })
  if (error) throw new Error(error.message)
  revalidatePath('/reservas')
}

export async function liberarReserva(formData: FormData) {
  const id = txt(formData, 'id_reserva')
  if (!id) return
  await supabase.from('reservas').update({ estado: 'LIBERADA' }).eq('id_reserva', id)
  revalidatePath('/reservas')
}

/** Libera una pre-reserva individual por su ID (una referencia de una cotización). */
export async function liberarPrereservaIndividual(id: string) {
  if (!id) throw new Error('ID requerido')
  await supabase
    .from('prereservas_cotizacion')
    .update({ estado: 'LIBERADA', updated_at: new Date().toISOString() })
    .eq('id', id)
    .in('estado', ['ACTIVA', 'CONFIRMADA'])
  revalidatePath('/reservas')
  revalidatePath('/ventas/prereservas')
  revalidatePath('/inventario')
}

/** Libera TODAS las pre-reservas activas de una cotización. */
export async function liberarTodasPrereservasCotizacion(cotizacionId: string) {
  if (!cotizacionId) throw new Error('ID requerido')
  await supabase
    .from('prereservas_cotizacion')
    .update({ estado: 'LIBERADA', updated_at: new Date().toISOString() })
    .eq('cotizacion_id', cotizacionId)
    .in('estado', ['ACTIVA', 'CONFIRMADA'])
  revalidatePath('/reservas')
  revalidatePath('/ventas/prereservas')
  revalidatePath('/inventario')
}

/** Confirma una pre-reserva individual (marca como CONFIRMADA, sigue bloqueando inventario). */
export async function confirmarPrereserva(id: string) {
  if (!id) throw new Error('ID requerido')
  await supabase
    .from('prereservas_cotizacion')
    .update({ estado: 'CONFIRMADA', updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('estado', 'ACTIVA')
  revalidatePath('/reservas')
  revalidatePath('/ventas/prereservas')
  revalidatePath('/inventario')
}

export async function guardarMotivoPrereservas(cotizacionId: string, motivo: string) {
  if (!cotizacionId || !motivo.trim()) return
  await supabase
    .from('prereservas_cotizacion')
    .update({ motivo: motivo.trim() })
    .eq('cotizacion_id', cotizacionId)
    .in('estado', ['ACTIVA', 'CONFIRMADA'])
}

// ── ORDENES DE COMPRA
export async function crearOC(formData: FormData) {
  const { error } = await supabase.from('ordenes_compra').insert({
    id_oc:    genId('OC'),
    proveedor: txt(formData, 'proveedor'),
    fecha:     txt(formData, 'fecha'),
    estado:   'PENDIENTE',
    moneda:    txt(formData, 'moneda') || 'COP',
    total:     parseFloat(formData.get('total') as string) || 0,
    estado_logistico: 'PENDIENTE',
  })
  if (error) throw new Error(error.message)
  revalidatePath('/transacciones')
}

// ── OC DETALLE
export async function crearOCDetalle(formData: FormData) {
  const { error } = await supabase.from('oc_detalle').insert({
    oc_id:       txt(formData, 'oc_id'),
    referencia:  txt(formData, 'referencia'),
    descripcion: txt(formData, 'descripcion'),
    cantidad:    parseFloat(formData.get('cantidad') as string) || 0,
    costo:       parseFloat(formData.get('costo') as string) || 0,
    eta:         txt(formData, 'eta'),
    estado:      'PENDIENTE',
  })
  if (error) throw new Error(error.message)
  revalidatePath('/transacciones')
}

// ── IMPORTACIONES
export async function crearImportacion(formData: FormData) {
  const { error } = await supabase.from('importaciones').insert({
    id_importacion: genId('IMP'),
    oc_id:          txt(formData, 'oc_id'),
    eta:            txt(formData, 'eta'),
    estado:         'EN_TRANSITO',
  })
  if (error) throw new Error(error.message)
  revalidatePath('/transacciones')
}

// ── RECEPCIONES
export async function crearRecepcion(formData: FormData) {
  const cantidad = parseFloat(formData.get('cantidad') as string)
  if (!cantidad || cantidad <= 0) throw new Error('Cantidad inválida')

  const idRecepcion = genId('REC')

  const { error } = await supabase.from('recepciones').insert({
    id_recepcion:      idRecepcion,
    fecha:             txt(formData, 'fecha'),
    referencia:        txt(formData, 'referencia'),
    cantidad,
    ubicacion_destino: txt(formData, 'ubicacion_destino'),
    oc_id:             txt(formData, 'oc_id'),
    importacion_id:    txt(formData, 'importacion_id'),
    observaciones:     txt(formData, 'observaciones'),
    usuario:           'sistema',
  })
  if (error) throw new Error(error.message)

  // Registrar movimiento ENTRADA automático
  await supabase.from('movimientos').insert({
    id_evento:         genId('MOV'),
    fecha:             txt(formData, 'fecha'),
    tipo_movimiento:   'ENTRADA',
    referencia:        txt(formData, 'referencia'),
    cantidad,
    ubicacion_destino: txt(formData, 'ubicacion_destino'),
    context:           `Recepción ${idRecepcion}`,
    usuario:           'sistema',
  })

  revalidatePath('/transacciones')
  revalidatePath('/movimientos')
  revalidatePath('/inventario')
}

// ── TRÁNSITOS
export async function crearTransito(formData: FormData) {
  const { error } = await supabase.from('transitos').insert({
    id_transito:  genId('TRN'),
    producto:     txt(formData, 'producto'),
    origen:       txt(formData, 'origen'),
    destino:      txt(formData, 'destino'),
    fecha_salida: txt(formData, 'fecha_salida'),
    eta:          txt(formData, 'eta'),
    estado:       'EN_TRANSITO',
  })
  if (error) throw new Error(error.message)
  revalidatePath('/transacciones')
}

// ── PEDIDOS FSM ─────────────────────────────────────────────────────────────

type LineaPedido = {
  lineal?:        string
  referencia:     string
  descripcion?:   string
  marca?:         string
  unidad_medida:  string
  cantidad:       number
  observaciones?: string
  orden:          number
}

type PedidoData = {
  nombre_proyecto:        string
  cotizacion_id?:         string   // UUID de cotización vinculada
  comercial_solicita:     string
  fecha_solicitud:        string
  fecha_planeada_entrega?: string
  ciudad_entrega?:        string
  ubicacion_id?:          string   // UUID de ubicación destino (bodega)
  persona_recibe?:        string
  numero_celular?:        string
  observaciones_entrega?: string
  lineas:                 LineaPedido[]
}

export async function crearPedido(data: PedidoData): Promise<{ id: string; numero_fsm: string }> {
  if (!data.nombre_proyecto?.trim())    throw new Error('El nombre del proyecto es obligatorio')
  if (!data.comercial_solicita?.trim()) throw new Error('El comercial es obligatorio')
  if (!data.lineas || data.lineas.length === 0) throw new Error('Debe incluir al menos una línea')

  // Validar que todas las referencias existan en maestro
  const referencias = [...new Set(data.lineas.map(l => l.referencia))]
  const { data: prods } = await supabase
    .from('productos')
    .select('referencia')
    .in('referencia', referencias)
    .eq('activo', true)
  const refsValidas = new Set((prods ?? []).map(p => p.referencia))
  const refFaltante = referencias.find(r => !refsValidas.has(r))
  if (refFaltante) throw new Error(`La referencia "${refFaltante}" no existe en el Maestro`)

  // Si hay cotización vinculada, obtener su numero para convertir prereservas
  let numeroCotizacionRef = ''
  if (data.cotizacion_id) {
    const { data: cot } = await supabase
      .from('cotizaciones')
      .select('numero_cotizacion')
      .eq('id', data.cotizacion_id)
      .single()
    numeroCotizacionRef = cot?.numero_cotizacion ?? ''
  }

  // Insertar encabezado (numero_fsm lo genera el trigger)
  const { data: pedido, error: errPedido } = await supabase
    .from('pedidos')
    .insert({
      nombre_proyecto:         data.nombre_proyecto.trim(),
      cotizacion_id:           data.cotizacion_id || null,
      comercial_solicita:      data.comercial_solicita.trim(),
      fecha_solicitud:         data.fecha_solicitud,
      fecha_planeada_entrega:  data.fecha_planeada_entrega || null,
      ciudad_entrega:          data.ciudad_entrega?.trim() || null,
      ubicacion_id:            data.ubicacion_id || null,
      persona_recibe:          data.persona_recibe?.trim() || null,
      numero_celular:          data.numero_celular?.trim() || null,
      observaciones_entrega:   data.observaciones_entrega?.trim() || null,
      estado:                  'Pendiente',
      estado_abastecimiento:   'Pendiente Aprobación',
    })
    .select('id, numero_fsm')
    .single()

  if (errPedido || !pedido) throw new Error(errPedido?.message ?? 'Error creando pedido')

  // Si hay cotización vinculada, marcarla con el FSM creado y convertir prereservas
  if (data.cotizacion_id) {
    await supabase
      .from('cotizaciones')
      .update({ fsm_asociado_id: pedido.id, estado: 'Convertida FSM' })
      .eq('id', data.cotizacion_id)
    // Convertir prereservas a reservas FSM reales
    await convertirPrereservaARealReserva(
      data.cotizacion_id,
      numeroCotizacionRef,
      data.nombre_proyecto,
    )
    revalidatePath(`/ventas/cotizaciones/${data.cotizacion_id}`)
    revalidatePath('/reservas')
    revalidatePath('/inventario')
  }

  // Insertar líneas de detalle
  const detalles = data.lineas.map(l => ({
    pedido_id:     pedido.id,
    lineal:        l.lineal?.trim() || null,
    referencia:    l.referencia.trim(),
    descripcion:   l.descripcion?.trim() || null,
    marca:         l.marca?.trim() || null,
    unidad_medida: l.unidad_medida || 'UND',
    cantidad:      l.cantidad,
    observaciones: l.observaciones?.trim() || null,
    orden:         l.orden,
  }))

  const { error: errDet } = await supabase.from('pedidos_detalle').insert(detalles)
  if (errDet) throw new Error(errDet.message)

  revalidatePath('/ventas')
  revalidatePath('/ventas/pedidos')
  revalidatePath('/aprobacion-fsm')

  return { id: pedido.id, numero_fsm: pedido.numero_fsm }
}

// ── PRODUCTOS — edición desde Maestro ───────────────────────────────────────

type ProductoUpdate = {
  id_producto:         string
  descripcion:         string | null
  marca:               string | null
  linea:               string | null
  sublinea:            string | null
  tipo_producto:       string | null
  unidad_medida:       string
  pais_origen:         string | null
  lead_time_dias:      number | null
  tipo_abastecimiento: string | null
  moq:                 number | null
  costo_unitario:      number | null
  costo_promedio:      number | null
  precio_venta:        number | null
  moneda:              string | null
  stock_min:           number | null
  stock_max:           number | null
  stock_seguridad:     number | null
  permite_negativo:    boolean
  activo:              boolean
  imagen_url:               string | null
  imagen_dimensiones_url:   string | null
  peso_volumen:             string | null
  codigo_barras:            string | null
  url_proveedor:            string | null
}

export async function actualizarProducto(data: ProductoUpdate) {
  if (!data.id_producto) throw new Error('ID de producto requerido')

  const { error } = await supabase
    .from('productos')
    .update({
      descripcion:         data.descripcion,
      marca:               data.marca,
      linea:               data.linea,
      sublinea:            data.sublinea,
      tipo_producto:       data.tipo_producto,
      unidad_medida:       data.unidad_medida,
      pais_origen:         data.pais_origen,
      lead_time_dias:      data.lead_time_dias,
      tipo_abastecimiento: data.tipo_abastecimiento,
      moq:                 data.moq,
      costo_unitario:      data.costo_unitario,
      costo_promedio:      data.costo_promedio,
      precio_venta:        data.precio_venta,
      moneda:              data.moneda,
      stock_min:           data.stock_min,
      stock_max:           data.stock_max,
      stock_seguridad:     data.stock_seguridad,
      permite_negativo:    data.permite_negativo,
      activo:              data.activo,
      imagen_url:              data.imagen_url,
      imagen_dimensiones_url:  data.imagen_dimensiones_url,
      peso_volumen:            data.peso_volumen,
      codigo_barras:           data.codigo_barras,
      url_proveedor:           data.url_proveedor,
      fecha_actualizacion:     new Date().toISOString(),
    })
    .eq('id_producto', data.id_producto)

  if (error) throw new Error(error.message)

  revalidatePath('/productos')
  revalidatePath('/api/referencias')
  revalidatePath('/api/marcas')
}

export async function agregarLineaPedido(formData: FormData) {
  const pedido_id   = formData.get('pedido_id') as string
  const lineal      = formData.get('lineal') as string
  const referencia  = formData.get('referencia') as string
  const cantidad    = parseFloat(formData.get('cantidad') as string)
  const observaciones = formData.get('observaciones') as string

  if (!pedido_id || !referencia) throw new Error('Datos requeridos incompletos')
  if (isNaN(cantidad) || cantidad <= 0) throw new Error('Cantidad inválida')

  // Auto-completar descripcion, marca y unidad desde productos
  const { data: prod } = await supabase
    .from('productos')
    .select('descripcion, marca, unidad_medida')
    .eq('referencia', referencia.trim())
    .eq('activo', true)
    .single()

  if (!prod) throw new Error(`La referencia "${referencia}" no existe en el Maestro`)

  const { error } = await supabase.from('pedidos_detalle').insert({
    pedido_id,
    lineal:        lineal?.trim() || null,
    referencia:    referencia.trim(),
    descripcion:   prod.descripcion ?? null,
    marca:         prod.marca ?? null,
    unidad_medida: prod.unidad_medida || 'UND',
    cantidad,
    observaciones: observaciones?.trim() || null,
    orden:         0,
    updated_at:    new Date().toISOString(),
  })

  if (error) throw new Error(error.message)
  revalidatePath(`/ventas/pedidos/${pedido_id}`)
}

export async function actualizarLineaPedido(formData: FormData) {
  const id          = formData.get('id') as string
  const pedido_id   = formData.get('pedido_id') as string
  const lineal      = formData.get('lineal') as string
  const cantidad    = parseFloat(formData.get('cantidad') as string)
  const marca       = formData.get('marca') as string
  const observaciones = formData.get('observaciones') as string
  const referencia  = formData.get('referencia') as string

  if (!id || !pedido_id) throw new Error('ID de línea requerido')
  if (isNaN(cantidad) || cantidad <= 0) throw new Error('Cantidad inválida')

  // Refrescar descripcion y marca desde productos si disponible
  let descripcion: string | null = null
  let marcaFinal = marca || null
  if (referencia) {
    const { data: prod } = await supabase
      .from('productos')
      .select('descripcion, marca')
      .eq('referencia', referencia.trim())
      .single()
    if (prod) {
      descripcion = prod.descripcion ?? null
      if (!marcaFinal) marcaFinal = prod.marca ?? null
    }
  }

  const { error } = await supabase
    .from('pedidos_detalle')
    .update({
      lineal:        lineal || null,
      cantidad,
      descripcion,
      marca:         marcaFinal,
      observaciones: observaciones || null,
      updated_at:    new Date().toISOString(),
    })
    .eq('id', id)

  if (error) throw new Error(error.message)
  revalidatePath(`/ventas/pedidos/${pedido_id}`)
}

export async function eliminarLineaPedido(formData: FormData) {
  const id        = formData.get('id') as string
  const pedido_id = formData.get('pedido_id') as string
  if (!id || !pedido_id) throw new Error('ID requerido')

  const { error } = await supabase
    .from('pedidos_detalle')
    .delete()
    .eq('id', id)

  if (error) throw new Error(error.message)
  revalidatePath(`/ventas/pedidos/${pedido_id}`)
}

export async function actualizarEstadoPedido(formData: FormData) {
  const id     = formData.get('id') as string
  const estado = formData.get('estado') as string
  if (!id || !estado) return

  const { error } = await supabase
    .from('pedidos')
    .update({ estado })
    .eq('id', id)

  if (error) throw new Error(error.message)
  revalidatePath('/ventas')
  revalidatePath('/ventas/pedidos')
  revalidatePath(`/ventas/pedidos/${id}`)
}

// ── COTIZACIONES ───────────────────────────────────────────────────────────
type CotizacionData = {
  nombre_proyecto:         string
  comercial_solicita:      string
  cliente_id?:             string
  fecha_solicitud:         string
  fecha_vigencia?:         string
  fecha_entrega_estimada?: string
  direccion_entrega?:      string
  persona_recibe?:         string
  numero_celular?:         string
  observaciones?:          string
  encabezado?:             string
  validez_oferta?:         string
  liquidacion?:            string
  descuento_pct?:          number   // Descuento global sobre el subtotal (0-100)
  propuesta_numero?:       number
  propuesta_grupo_id?:     string
  tipo_cotizacion?:        'Productos' | 'Instalacion' | 'Reparaciones'
  cotizacion_origen_id?:   string
  lineas: Array<{
    lineal?:                   string
    zona?:                     string
    referencia:                string
    descripcion?:              string
    marca?:                    string
    unidad_medida:             string
    cantidad:                  number
    precio_unitario?:          number
    descuento_pct?:            number
    observaciones?:            string
    valor_costo?:              number
    trm?:                      number
    factor_margen?:            number
    costo_cop?:                number
    valor_unitario_antes_iva?: number
    valor_subtotal?:           number
    tipo_abastecimiento?:      string
    moneda?:                   string
    orden:                     number
    prereserva?:              boolean
  }>
}

export async function crearCotizacion(data: CotizacionData): Promise<{ id: string; numero_cotizacion: string }> {
  if (!data.nombre_proyecto?.trim()) throw new Error('El nombre del proyecto es obligatorio')
  if (!data.comercial_solicita?.trim()) throw new Error('El comercial que solicita es obligatorio')
  if (!data.lineas?.length) throw new Error('Agrega al menos una línea')

  // Solo validar referencias en el maestro de productos para cotizaciones de tipo Productos
  if (!data.tipo_cotizacion || data.tipo_cotizacion === 'Productos') {
    const referencias = data.lineas.map(l => l.referencia)
    const { data: prods } = await supabase.from('productos').select('referencia').in('referencia', referencias).eq('activo', true)
    const refsValidas = new Set((prods ?? []).map(p => p.referencia))
    const refFaltante = referencias.find(r => !refsValidas.has(r))
    if (refFaltante) throw new Error(`La referencia "${refFaltante}" no existe en el Maestro`)
  }

  // Generar número de cotización: COT-{ALIAS}{MM}{YYYY}{CONSECUTIVO_4}
  // Ej: COT-CB0320260004
  const { data: numData, error: numErr } = await supabase.rpc('generar_numero_cotizacion', {
    p_comercial_nombre: data.comercial_solicita.trim(),
    p_fecha_solicitud:  data.fecha_solicitud,
  })
  if (numErr || !numData) throw new Error('No se pudo generar el número de cotización: ' + (numErr?.message ?? 'sin respuesta'))
  const baseRpc = numData as string

  // ── Construir número final con sufijo de propuesta ──────────────────────────
  let numeroCotizacion: string
  if (!data.propuesta_grupo_id || (data.propuesta_numero ?? 1) === 1) {
    // Primera propuesta: BASE → BASEP1
    numeroCotizacion = `${baseRpc}P1`
  } else {
    // Propuesta N: buscar el número de la propuesta 1 del grupo para extraer la base
    const { data: p1 } = await supabase
      .from('cotizaciones')
      .select('numero_cotizacion')
      .or(`id.eq.${data.propuesta_grupo_id},propuesta_grupo_id.eq.${data.propuesta_grupo_id}`)
      .eq('propuesta_numero', 1)
      .maybeSingle()
    const baseNum = p1?.numero_cotizacion
      ? p1.numero_cotizacion.replace(/P\d+(V\d+)?$/, '')
      : baseRpc
    numeroCotizacion = `${baseNum}P${data.propuesta_numero}`
  }

  const { data: cot, error: errCot } = await supabase
    .from('cotizaciones')
    .insert({
      numero_cotizacion:       numeroCotizacion,
      nombre_proyecto:         data.nombre_proyecto.trim(),
      comercial_solicita:      data.comercial_solicita.trim(),
      cliente_id:              data.cliente_id || null,
      fecha_solicitud:         data.fecha_solicitud,
      fecha_vigencia:          data.fecha_vigencia || null,
      fecha_entrega_estimada:  data.fecha_entrega_estimada || null,
      direccion_entrega:       data.direccion_entrega?.trim() || null,
      persona_recibe:          data.persona_recibe?.trim() || null,
      numero_celular:          data.numero_celular?.trim() || null,
      observaciones:           data.observaciones?.trim() || null,
      encabezado:              data.encabezado?.trim() || null,
      validez_oferta:          data.validez_oferta?.trim() || '15 días',
      liquidacion:             data.liquidacion?.trim() || 'Pesos colombianos (COP)',
      propuesta_numero:        data.propuesta_numero ?? 1,
      propuesta_grupo_id:      data.propuesta_grupo_id ?? null,
      tipo_cotizacion:         data.tipo_cotizacion ?? 'Productos',
      cotizacion_origen_id:    data.cotizacion_origen_id ?? null,
      descuento_pct:           data.descuento_pct ?? 0,
      estado:                  'Borrador',
    })
    .select('id, numero_cotizacion')
    .single()

  if (errCot || !cot) throw new Error(errCot?.message ?? 'Error creando cotización')

  const detalles = data.lineas.map(l => ({
    cotizacion_id:            cot.id,
    lineal:                   l.lineal?.trim() || null,
    zona:                     l.zona?.trim() || null,
    referencia:               l.referencia.trim(),
    descripcion:              l.descripcion?.trim() || null,
    marca:                    l.marca?.trim() || null,
    unidad_medida:            l.unidad_medida || 'UND',
    cantidad:                 l.cantidad,
    precio_unitario:          l.precio_unitario || null,
    descuento_pct:            l.descuento_pct || 0,
    observaciones:            l.observaciones?.trim() || null,
    valor_costo:              l.valor_costo || null,
    trm:                      l.trm || null,
    factor_margen:            l.factor_margen || null,
    costo_cop:                l.costo_cop || null,
    valor_unitario_antes_iva: l.valor_unitario_antes_iva || null,
    valor_subtotal:           l.valor_subtotal || null,
    tipo_abastecimiento:      l.tipo_abastecimiento || null,
    moneda:                   l.moneda || 'USD',
    orden:                    l.orden,
    prereserva:              l.prereserva ?? false,
  }))

  const { error: errDet } = await supabase.from('cotizaciones_detalle').insert(detalles)
  if (errDet) throw new Error(errDet.message)

  revalidatePath('/ventas/cotizaciones')
  return { id: cot.id, numero_cotizacion: cot.numero_cotizacion }
}

// ── CICLO DE VIDA DE COTIZACIÓN ──────────────────────────────────────────────

/** Marca la cotización como Enviada y registra la fecha de envío */
export async function marcarCotizacionEnviada(id: string) {
  if (!id) throw new Error('ID requerido')
  const { error } = await supabase
    .from('cotizaciones')
    .update({ estado: 'Enviada', fecha_envio: new Date().toISOString() })
    .eq('id', id)
  if (error) throw new Error(error.message)
  await aplicarPrereservaCotizacion(id)
  revalidatePath('/ventas/cotizaciones')
  revalidatePath(`/ventas/cotizaciones/${id}`)
  revalidatePath('/inventario')
}

/**
 * Marca la cotización como Rechazada, registra el motivo y la observación.
 * Permite trazabilidad completa del rechazo para análisis comercial.
 */
export async function marcarCotizacionRechazada(
  id: string,
  motivo: string,
  observacion: string
) {
  if (!id)     throw new Error('ID requerido')
  if (!motivo) throw new Error('El motivo de rechazo es obligatorio')
  const { error } = await supabase
    .from('cotizaciones')
    .update({
      estado:               'Rechazada',
      fecha_rechazo:        new Date().toISOString(),
      motivo_rechazo:       motivo,
      observacion_rechazo:  observacion?.trim() || null,
    })
    .eq('id', id)
  if (error) throw new Error(error.message)
  await liberarPrereservaCotizacion(id)
  revalidatePath('/ventas/cotizaciones')
  revalidatePath(`/ventas/cotizaciones/${id}`)
  revalidatePath('/inventario')
}

/**
 * Marca las demás propuestas del mismo grupo como 'No Elegida'.
 * La propuesta elegida (id) continúa su flujo normal sin cambios de estado.
 */
/** Devuelve cotizaciones recientes de un cliente para vincular a instalación/reparación */
export async function getCotizacionesPorCliente(clienteId: string) {
  const { data } = await supabase
    .from('cotizaciones')
    .select('id, numero_cotizacion, nombre_proyecto, estado')
    .eq('cliente_id', clienteId)
    .not('estado', 'in', '("No Elegida","Rechazada","Ajustada")')
    .order('created_at', { ascending: false })
    .limit(25)
  return data ?? []
}

export async function marcarPropuestaElegida(id: string) {
  if (!id) throw new Error('ID requerido')

  const { data: cot } = await supabase
    .from('cotizaciones')
    .select('propuesta_grupo_id, propuesta_numero')
    .eq('id', id)
    .single()

  if (!cot) throw new Error('Cotización no encontrada')

  const grupoId = cot.propuesta_grupo_id ?? null

  if (grupoId) {
    // La elegida es P2, P3, etc. → grupoId = id del ancla (P1)

    // 1. Marcar otras Pn (propuesta_grupo_id = grupoId) excepto la elegida
    const { error: e1 } = await supabase
      .from('cotizaciones')
      .update({ estado: 'No Elegida' })
      .eq('propuesta_grupo_id', grupoId)
      .neq('id', id)
    if (e1) throw new Error(e1.message)

    // 2. Marcar el ancla (P1) — tiene propuesta_grupo_id NULL, se busca por su id
    const { error: e2 } = await supabase
      .from('cotizaciones')
      .update({ estado: 'No Elegida' })
      .eq('id', grupoId)
    if (e2) throw new Error(e2.message)
  } else {
    // La elegida ES el ancla (P1) → marcar todas las que apuntan a su id
    const { error } = await supabase
      .from('cotizaciones')
      .update({ estado: 'No Elegida' })
      .eq('propuesta_grupo_id', id)
    if (error) throw new Error(error.message)
  }

  revalidatePath('/ventas/cotizaciones')
  revalidatePath(`/ventas/cotizaciones/${id}`)
}

/**
 * Helper: marca todas las propuestas hermanas del mismo grupo como 'No Elegida'.
 *
 * Estructura del grupo:
 *  - P1 (ancla): propuesta_grupo_id = NULL, su ID es la referencia del grupo
 *  - P2, P3...: propuesta_grupo_id = P1.id
 *
 * Cuando se aprueba P1: las hermanas tienen propuesta_grupo_id = P1.id → query directo.
 * Cuando se aprueba P2: grupoId = P1.id.
 *   - Las otras Pn tienen propuesta_grupo_id = P1.id → se marcan con eq('propuesta_grupo_id').
 *   - P1 tiene propuesta_grupo_id = NULL → NO cae en esa query, hay que marcarla por id.
 */
async function marcarHermanasNoElegidas(id: string): Promise<void> {
  const { data: cot } = await supabase
    .from('cotizaciones')
    .select('propuesta_grupo_id')
    .eq('id', id)
    .single()

  if (!cot) return

  const grupoId = cot.propuesta_grupo_id ?? null

  if (grupoId) {
    // Caso: la aprobada es P2, P3, etc. → grupoId = id del ancla (P1)

    // 1. Marcar otras Pn (tienen propuesta_grupo_id = grupoId) excepto la actual
    await supabase
      .from('cotizaciones')
      .update({ estado: 'No Elegida' })
      .eq('propuesta_grupo_id', grupoId)
      .neq('id', id)

    // 2. Marcar el ancla (P1) — tiene propuesta_grupo_id NULL, se busca por su id
    await supabase
      .from('cotizaciones')
      .update({ estado: 'No Elegida' })
      .eq('id', grupoId)
  } else {
    // Caso: la aprobada ES el ancla (P1) → marcar todas las que apuntan a su id
    await supabase
      .from('cotizaciones')
      .update({ estado: 'No Elegida' })
      .eq('propuesta_grupo_id', id)
  }
}

/** Marca la cotización como Aprobada Pendiente Anticipo (sin abono) */
export async function marcarCotizacionPendientePago(id: string) {
  if (!id) throw new Error('ID requerido')

  // Marcar propuestas hermanas como No Elegida
  await marcarHermanasNoElegidas(id)

  const { error } = await supabase
    .from('cotizaciones')
    .update({ estado: 'Aprobada Pendiente Anticipo' })
    .eq('id', id)
  if (error) throw new Error(error.message)
  await aplicarPrereservaCotizacion(id)
  revalidatePath('/ventas/cotizaciones')
  revalidatePath(`/ventas/cotizaciones/${id}`)
  revalidatePath('/inventario')
}

/** Marca la cotización como Aprobada con abono registrado */
export async function marcarCotizacionAprobada(
  id: string,
  abono?: number,
  metodoPago?: string,
  observaciones?: string,
) {
  if (!id) throw new Error('ID requerido')

  // Marcar propuestas hermanas como No Elegida
  await marcarHermanasNoElegidas(id)

  const payload: Record<string, any> = {
    estado:           'Aprobada',
    fecha_aprobacion: new Date().toISOString(),
  }

  if (abono != null && abono > 0) {
    payload.abono = abono

    const concepto = metodoPago?.trim()
      ? (observaciones?.trim() ? `${metodoPago} — ${observaciones.trim()}` : metodoPago)
      : 'Abono inicial de aprobación'

    // Registrar el abono inicial en la tabla de historial
    const { error: errAbono } = await supabase
      .from('cotizaciones_abonos')
      .insert({ cotizacion_id: id, monto: abono, concepto })
    if (errAbono) throw new Error(errAbono.message)
  }

  const { error } = await supabase
    .from('cotizaciones')
    .update(payload)
    .eq('id', id)
  if (error) throw new Error(error.message)
  await aplicarPrereservaCotizacion(id)
  revalidatePath('/ventas/cotizaciones')
  revalidatePath(`/ventas/cotizaciones/${id}`)
  revalidatePath('/ventas/saldos')
  revalidatePath('/ventas/pedidos/nuevo')
  revalidatePath('/inventario')
}

/**
 * Registra abono con comprobantes y deja la cotización en "Por Aprobar Financiera".
 * El área financiera deberá confirmar el pago para moverla a "Aprobada".
 */
export async function marcarCotizacionPorAprobarFinanciera(
  id:              string,
  abono:           number,
  metodoPago:      string,
  observaciones:   string,
  comprobanteUrls: string[],
) {
  if (!id)                        throw new Error('ID requerido')
  if (!abono || abono <= 0)       throw new Error('Monto de abono inválido')
  if (!metodoPago?.trim())        throw new Error('Selecciona un método de pago')

  const concepto = observaciones?.trim()
    ? `${metodoPago} — ${observaciones.trim()}`
    : metodoPago

  // Insertar abono con URLs de comprobantes
  const { error: errAbono } = await supabase
    .from('cotizaciones_abonos')
    .insert({
      cotizacion_id:    id,
      monto:            abono,
      concepto,
      comprobante_urls: comprobanteUrls.length > 0 ? comprobanteUrls : null,
    })
  if (errAbono) throw new Error(errAbono.message)

  // Poner la cotización en espera de revisión financiera
  const { error } = await supabase
    .from('cotizaciones')
    .update({
      estado: 'Por Aprobar Financiera',
      abono,
    })
    .eq('id', id)
  if (error) throw new Error(error.message)
  await aplicarPrereservaCotizacion(id)
  revalidatePath('/ventas/cotizaciones')
  revalidatePath(`/ventas/cotizaciones/${id}`)
  revalidatePath('/ventas/saldos')
  revalidatePath('/ventas/aprobacion-financiera')
  revalidatePath('/inventario')
}

/**
 * El área financiera confirma el pago: la cotización pasa a "Aprobada".
 * También marca propuestas hermanas como "No Elegida".
 */
export async function aprobarCotizacionPorFinanciera(id: string) {
  if (!id) throw new Error('ID requerido')

  await marcarHermanasNoElegidas(id)

  const { error } = await supabase
    .from('cotizaciones')
    .update({
      estado:           'Aprobada',
      fecha_aprobacion: new Date().toISOString(),
    })
    .eq('id', id)
  if (error) throw new Error(error.message)
  await aplicarPrereservaCotizacion(id)
  revalidatePath('/ventas/cotizaciones')
  revalidatePath(`/ventas/cotizaciones/${id}`)
  revalidatePath('/ventas/saldos')
  revalidatePath('/ventas/aprobacion-financiera')
  revalidatePath('/ventas/pedidos/nuevo')
  revalidatePath('/inventario')
}

/**
 * El área financiera rechaza el pago: la cotización vuelve a "Enviada"
 * y el abono pendiente queda marcado con observación de rechazo.
 */
export async function rechazarCotizacionPorFinanciera(id: string, motivo: string) {
  if (!id) throw new Error('ID requerido')

  // Actualizar el concepto del abono más reciente para dejar trazabilidad
  const { data: abonos } = await supabase
    .from('cotizaciones_abonos')
    .select('id')
    .eq('cotizacion_id', id)
    .order('created_at', { ascending: false })
    .limit(1)

  if (abonos && abonos.length > 0) {
    await supabase
      .from('cotizaciones_abonos')
      .update({ concepto: `[RECHAZADO FINANCIERA] ${motivo ?? 'Sin motivo'}` })
      .eq('id', abonos[0].id)
  }

  // Volver a Enviada para que el comercial pueda reenviar comprobante correcto
  const { error } = await supabase
    .from('cotizaciones')
    .update({ estado: 'Enviada', abono: 0 })
    .eq('id', id)
  if (error) throw new Error(error.message)
  // Enviada sigue siendo estado con prereserva: refrescar por si las líneas cambiaron
  await aplicarPrereservaCotizacion(id)
  revalidatePath('/ventas/cotizaciones')
  revalidatePath(`/ventas/cotizaciones/${id}`)
  revalidatePath('/ventas/aprobacion-financiera')
  revalidatePath('/ventas/saldos')
  revalidatePath('/inventario')
}

/** Registra un nuevo abono a una cotización aprobada y actualiza el acumulado */
export async function registrarAbonoCotizacion(
  cotizacionId:  string,
  monto:         number,
  metodoPago:    string,
  observaciones: string,
) {
  if (!cotizacionId) throw new Error('ID de cotización requerido')
  if (!monto || monto <= 0) throw new Error('Monto de abono inválido')
  if (!metodoPago?.trim()) throw new Error('Selecciona un método de pago')

  const concepto = observaciones?.trim()
    ? `${metodoPago} — ${observaciones.trim()}`
    : metodoPago

  // Insertar registro de abono
  const { error: errInsert } = await supabase
    .from('cotizaciones_abonos')
    .insert({
      cotizacion_id: cotizacionId,
      monto,
      concepto,
    })
  if (errInsert) throw new Error(errInsert.message)

  // Recalcular total abonado para esta cotización
  const { data: abonos, error: errSum } = await supabase
    .from('cotizaciones_abonos')
    .select('monto')
    .eq('cotizacion_id', cotizacionId)
  if (errSum) throw new Error(errSum.message)

  const totalAbonado = (abonos ?? []).reduce((s, a) => s + Number(a.monto), 0)

  // Actualizar acumulado en cotizaciones
  const { error: errUpd } = await supabase
    .from('cotizaciones')
    .update({ abono: totalAbonado })
    .eq('id', cotizacionId)
  if (errUpd) throw new Error(errUpd.message)

  revalidatePath('/ventas/saldos')
  revalidatePath('/ventas/cotizaciones')
  revalidatePath(`/ventas/cotizaciones/${cotizacionId}`)
  return { totalAbonado }
}

/**
 * Crea una nueva versión de la cotización via RPC.
 * La cotización origen pasa a "En revisión".
 * Retorna el ID de la nueva versión.
 */
export async function crearNuevaVersionCotizacion(id: string, motivo: string): Promise<string> {
  if (!id) throw new Error('ID requerido')
  const { data, error } = await supabase.rpc('nueva_version_cotizacion', {
    p_cotizacion_id: id,
    p_motivo:        motivo?.trim() || null,
  })
  if (error || !data) throw new Error(error?.message ?? 'No se pudo crear la nueva versión')

  const newId = data as string

  // Copiar encabezado y condiciones comerciales de la cotización original a la nueva versión
  // (la función RPC puede no copiar estos campos)
  const { data: orig } = await supabase
    .from('cotizaciones')
    .select('encabezado, validez_oferta, liquidacion, impuestos, forma_pago, solicitud_mercancias, tiempo_entrega, garantia_luminaria, garantia_bombillo, instalacion, bodegaje, transporte, productos_descuento, nota, aceptacion_condiciones')
    .eq('id', id)
    .single()

  // ── Asignar número con sufijo Vn ────────────────────────────────────────────
  // La cotización origen tiene un número como "CB032026014P2" o "CB032026014P2V1".
  // La nueva versión debe ser "CB032026014P2V1", "CB032026014P2V2", etc.
  const { data: cotOrig } = await supabase
    .from('cotizaciones')
    .select('numero_cotizacion, propuesta_numero, propuesta_grupo_id')
    .eq('id', id)
    .single()

  if (cotOrig?.numero_cotizacion) {
    // Base de la propuesta: quitar sufijo Vn existente
    const proposalBase = cotOrig.numero_cotizacion.replace(/V\d+$/, '')
    // Contar versiones ya creadas con esa base
    const { count } = await supabase
      .from('cotizaciones')
      .select('id', { count: 'exact', head: true })
      .like('numero_cotizacion', `${proposalBase}V%`)
    const nextV = (count ?? 0) + 1
    const updates: Record<string, any> = {
      numero_cotizacion: `${proposalBase}V${nextV}`,
      // Heredar grupo de propuestas
      ...(cotOrig.propuesta_grupo_id ? { propuesta_grupo_id: cotOrig.propuesta_grupo_id } : {}),
      ...(cotOrig.propuesta_numero   ? { propuesta_numero:   cotOrig.propuesta_numero   } : {}),
    }
    // Copiar también condiciones comerciales
    if (orig) {
      for (const [k, v] of Object.entries(orig)) {
        if (v != null && v !== '') updates[k] = v
      }
    }
    await supabase.from('cotizaciones').update(updates).eq('id', newId)
  } else if (orig) {
    const campos: Record<string, any> = {}
    for (const [k, v] of Object.entries(orig)) {
      if (v != null && v !== '') campos[k] = v
    }
    if (Object.keys(campos).length > 0) {
      await supabase.from('cotizaciones').update(campos).eq('id', newId)
    }
  }

  // Forzar estado "Ajustada" en la versión origen (el RPC puede dejarla en "En revisión")
  await supabase
    .from('cotizaciones')
    .update({ estado: 'Ajustada', fecha_ajuste: new Date().toISOString() })
    .eq('id', id)
  // La versión origen mantiene su prereserva en estado Ajustada
  await aplicarPrereservaCotizacion(id)
  revalidatePath('/ventas/cotizaciones')
  revalidatePath(`/ventas/cotizaciones/${id}`)
  revalidatePath('/inventario')
  return newId
}

export async function actualizarCotizacion(formData: FormData) {
  const id = formData.get('id') as string
  if (!id) throw new Error('ID requerido')

  const nombre_proyecto = (formData.get('nombre_proyecto') as string)?.trim()
  if (!nombre_proyecto) throw new Error('El nombre del proyecto es obligatorio')

  const { error } = await supabase.from('cotizaciones').update({
    nombre_proyecto,
    comercial_solicita:      txt(formData, 'comercial_solicita'),
    cliente_id:              (formData.get('cliente_id') as string) || null,
    fecha_solicitud:         txt(formData, 'fecha_solicitud'),
    fecha_vigencia:          txt(formData, 'fecha_vigencia'),
    fecha_entrega_estimada:  txt(formData, 'fecha_entrega_estimada'),
    direccion_entrega:       txt(formData, 'direccion_entrega'),
    persona_recibe:          txt(formData, 'persona_recibe'),
    numero_celular:          txt(formData, 'numero_celular'),
    observaciones:           txt(formData, 'observaciones'),
    encabezado:              txt(formData, 'encabezado'),
    // Condiciones comerciales
    validez_oferta:          txt(formData, 'validez_oferta'),
    liquidacion:             txt(formData, 'liquidacion'),
    impuestos:               txt(formData, 'impuestos'),
    forma_pago:              txt(formData, 'forma_pago'),
    solicitud_mercancias:    txt(formData, 'solicitud_mercancias'),
    tiempo_entrega:          txt(formData, 'tiempo_entrega'),
    garantia_luminaria:      txt(formData, 'garantia_luminaria'),
    garantia_bombillo:       txt(formData, 'garantia_bombillo'),
    instalacion:             txt(formData, 'instalacion'),
    bodegaje:                txt(formData, 'bodegaje'),
    transporte:              txt(formData, 'transporte'),
    productos_descuento:     txt(formData, 'productos_descuento'),
    nota:                    txt(formData, 'nota'),
    aceptacion_condiciones:  txt(formData, 'aceptacion_condiciones'),
    descuento_pct:           parseFloat(formData.get('descuento_pct') as string) || 0,
  }).eq('id', id)

  if (error) throw new Error(error.message)
  revalidatePath('/ventas/cotizaciones')
  revalidatePath(`/ventas/cotizaciones/${id}`)
}

/** Actualiza solo el porcentaje de descuento global de una cotización */
export async function actualizarDescuentoCotizacion(id: string, pct: number) {
  if (!id) throw new Error('ID requerido')
  const valor = Math.min(Math.max(Number(pct) || 0, 0), 100)
  const { error } = await supabase
    .from('cotizaciones')
    .update({ descuento_pct: valor })
    .eq('id', id)
  if (error) throw new Error(error.message)
  revalidatePath('/ventas/cotizaciones')
  revalidatePath(`/ventas/cotizaciones/${id}`)
  revalidatePath('/ventas/saldos')
}

export async function actualizarEstadoCotizacion(formData: FormData) {
  const id     = formData.get('id') as string
  const estado = formData.get('estado') as string
  if (!id || !estado) return
  const { error } = await supabase.from('cotizaciones').update({ estado }).eq('id', id)
  if (error) throw new Error(error.message)

  // Gestión automática de prereservas según el nuevo estado
  if (ESTADOS_CON_PRERESERVA.has(estado)) {
    await aplicarPrereservaCotizacion(id)
  } else if (ESTADOS_LIBERAR_PRERESERVA.has(estado)) {
    await liberarPrereservaCotizacion(id)
  } else if (estado === 'Convertida FSM') {
    const { data: cot } = await supabase
      .from('cotizaciones')
      .select('numero_cotizacion, nombre_proyecto')
      .eq('id', id)
      .single()
    await convertirPrereservaARealReserva(id, cot?.numero_cotizacion ?? '', cot?.nombre_proyecto ?? '')
    revalidatePath('/reservas')
  }
  revalidatePath('/ventas/cotizaciones')
  revalidatePath(`/ventas/cotizaciones/${id}`)
  revalidatePath('/inventario')
}

export async function agregarLineaCotizacion(formData: FormData) {
  const cotizacion_id       = formData.get('cotizacion_id') as string
  const referencia          = formData.get('referencia') as string
  const cantidad            = parseFloat(formData.get('cantidad') as string)
  const precio_unitario     = parseFloat(formData.get('precio_unitario') as string) || null
  const descuento_pct       = parseFloat(formData.get('descuento_pct') as string) || 0
  const zona                = (formData.get('zona') as string)?.trim() || null
  const valor_costo         = parseFloat(formData.get('valor_costo') as string) || null
  const trm                 = parseFloat(formData.get('trm') as string) || null
  const factor_margen       = parseFloat(formData.get('factor_margen') as string) || null
  const tipo_abastecimiento = (formData.get('tipo_abastecimiento') as string)?.trim() || null
  const moneda              = (formData.get('moneda') as string)?.trim() || 'USD'

  if (!cotizacion_id || !referencia) throw new Error('Datos requeridos incompletos')
  if (isNaN(cantidad) || cantidad <= 0) throw new Error('Cantidad inválida')
  const { data: prod } = await supabase.from('productos').select('descripcion, marca, unidad_medida').eq('referencia', referencia.trim()).eq('activo', true).single()
  if (!prod) throw new Error(`La referencia "${referencia}" no existe en el Maestro`)

  // Calcular campos derivados
  const costo_cop = (valor_costo ?? 0) * (trm ?? 1)
  const valor_unitario_antes_iva = (factor_margen ?? 1) * costo_cop
  const valor_subtotal = valor_unitario_antes_iva * cantidad

  const prereserva = formData.get('prereserva') === 'on'

  const { error } = await supabase.from('cotizaciones_detalle').insert({
    cotizacion_id,
    lineal:                  (formData.get('lineal') as string)?.trim() || null,
    referencia:              referencia.trim(),
    descripcion:             prod.descripcion ?? null,
    marca:                   prod.marca ?? null,
    unidad_medida:           prod.unidad_medida || 'UND',
    cantidad, precio_unitario, descuento_pct,
    observaciones:           (formData.get('observaciones') as string)?.trim() || null,
    zona, valor_costo, trm, factor_margen,
    costo_cop, valor_unitario_antes_iva, valor_subtotal,
    tipo_abastecimiento, moneda, prereserva,
    orden: 0, updated_at: new Date().toISOString(),
  })
  if (error) throw new Error(error.message)
  // Refrescar prereserva si la cotización está en estado activo O si la línea tiene el flag
  const { data: cotEstado } = await supabase.from('cotizaciones').select('estado').eq('id', cotizacion_id).single()
  if (cotEstado && (ESTADOS_CON_PRERESERVA.has(cotEstado.estado) || prereserva)) {
    await aplicarPrereservaCotizacion(cotizacion_id)
  }
  revalidatePath(`/ventas/cotizaciones/${cotizacion_id}`)
  revalidatePath('/inventario')
}

export async function actualizarLineaCotizacion(formData: FormData) {
  const id                  = formData.get('id') as string
  const cotizacion_id       = formData.get('cotizacion_id') as string
  const referencia          = formData.get('referencia') as string
  const cantidad            = parseFloat(formData.get('cantidad') as string)
  const precio_unitario     = parseFloat(formData.get('precio_unitario') as string) || null
  const descuento_pct       = parseFloat(formData.get('descuento_pct') as string) || 0
  const zona                = (formData.get('zona') as string)?.trim() || null
  const valor_costo         = parseFloat(formData.get('valor_costo') as string) || null
  const trm                 = parseFloat(formData.get('trm') as string) || null
  const factor_margen       = parseFloat(formData.get('factor_margen') as string) || null

  if (!id || !cotizacion_id) throw new Error('ID requerido')
  if (isNaN(cantidad) || cantidad <= 0) throw new Error('Cantidad inválida')

  let descripcion: string | null = null
  let marca: string | null = (formData.get('marca') as string)?.trim() || null
  if (referencia) {
    const { data: prod } = await supabase.from('productos').select('descripcion, marca').eq('referencia', referencia.trim()).single()
    if (prod) { descripcion = prod.descripcion ?? null; if (!marca) marca = prod.marca ?? null }
  }

  // Calcular campos derivados
  const costo_cop = (valor_costo ?? 0) * (trm ?? 1)
  const valor_unitario_antes_iva = (factor_margen ?? 1) * costo_cop
  const valor_subtotal = valor_unitario_antes_iva * cantidad

  const prereserva = formData.get('prereserva') === 'on'

  const { error } = await supabase.from('cotizaciones_detalle').update({
    lineal:                  (formData.get('lineal') as string)?.trim() || null,
    cantidad, descripcion, marca, precio_unitario, descuento_pct,
    observaciones:           (formData.get('observaciones') as string)?.trim() || null,
    zona, valor_costo, trm, factor_margen,
    costo_cop, valor_unitario_antes_iva, valor_subtotal,
    prereserva,
    updated_at:              new Date().toISOString(),
  }).eq('id', id)
  if (error) throw new Error(error.message)
  // Refrescar prereserva si la cotización está en estado activo O si la línea tiene el flag
  const { data: cotEstado2 } = await supabase.from('cotizaciones').select('estado').eq('id', cotizacion_id).single()
  if (cotEstado2 && (ESTADOS_CON_PRERESERVA.has(cotEstado2.estado) || prereserva)) {
    await aplicarPrereservaCotizacion(cotizacion_id)
  }
  revalidatePath(`/ventas/cotizaciones/${cotizacion_id}`)
  revalidatePath('/inventario')
}

export async function eliminarLineaCotizacion(formData: FormData) {
  const id            = formData.get('id') as string
  const cotizacion_id = formData.get('cotizacion_id') as string
  if (!id) throw new Error('ID requerido')
  const { error } = await supabase.from('cotizaciones_detalle').delete().eq('id', id)
  if (error) throw new Error(error.message)
  revalidatePath(`/ventas/cotizaciones/${cotizacion_id}`)
}

// ── UBICACIONES ────────────────────────────────────────────────────────────
export async function crearUbicacion(formData: FormData) {
  const codigo = txt(formData, 'codigo')
  if (!codigo) throw new Error('El código es requerido')
  const { error } = await supabase.from('ubicaciones').insert({
    id_ubicacion:   codigo,
    codigo,
    nombre:         txt(formData, 'nombre') ?? codigo,
    descripcion:    txt(formData, 'descripcion'),
    tipo_ubicacion: txt(formData, 'tipo_ubicacion') ?? 'BODEGA',
    ciudad:         txt(formData, 'ciudad'),
    direccion:      txt(formData, 'direccion'),
    es_fisica:      formData.get('es_fisica') === 'true',
    permite_stock:  formData.get('permite_stock') !== 'false',
    activo:         true,
  })
  if (error) throw new Error(error.message)
  revalidatePath('/ubicaciones')
}

export async function actualizarUbicacion(formData: FormData) {
  const id = formData.get('id') as string
  if (!id) throw new Error('ID requerido')
  const { error } = await supabase.from('ubicaciones').update({
    nombre:         txt(formData, 'nombre'),
    descripcion:    txt(formData, 'descripcion'),
    tipo_ubicacion: txt(formData, 'tipo_ubicacion'),
    ciudad:         txt(formData, 'ciudad'),
    direccion:      txt(formData, 'direccion'),
    permite_stock:  formData.get('permite_stock') !== 'false',
    activo:         formData.get('activo') === 'true',
  }).eq('id', id)
  if (error) throw new Error(error.message)
  revalidatePath('/ubicaciones')
}

// ── TERCEROS ───────────────────────────────────────────────────────────────
export async function crearTercero(formData: FormData): Promise<{ id: string; nombre: string; contacto: string|null; ciudad: string|null; direccion: string|null }> {
  const nombre          = txt(formData, 'nombre')
  const comercial       = txt(formData, 'comercial')
  const tipo_tercero    = txt(formData, 'tipo_tercero')
  const origen_cliente  = txt(formData, 'origen_cliente')
  const tipo_cliente    = txt(formData, 'tipo_cliente')
  const ciudad          = txt(formData, 'ciudad')

  if (!nombre)         throw new Error('El nombre comercial es requerido')
  if (!tipo_tercero)   throw new Error('El tipo de tercero es requerido')
  if (!origen_cliente) throw new Error('El origen de cliente es requerido')
  if (!tipo_cliente)   throw new Error('El tipo de cliente es requerido')
  if (!ciudad)         throw new Error('La ciudad es requerida')
  if (!comercial)      throw new Error('El comercial asignado es requerido')

  const id_tercero = genId('TERC')
  const { data, error } = await supabase.from('terceros').insert({
    id_tercero,
    nombre,
    razon_social:   txt(formData, 'razon_social'),
    tipo_tercero:   tipo_tercero ?? 'CLIENTE',
    documento:      txt(formData, 'documento'),
    email:          txt(formData, 'email'),
    telefono:       txt(formData, 'telefono'),
    ciudad,
    direccion:      txt(formData, 'direccion'),
    contacto:       txt(formData, 'contacto'),
    comercial,
    origen_cliente,
    tipo_cliente,
    activo:         true,
  }).select('id, nombre, contacto, ciudad, direccion').single()
  if (error) throw new Error(error.message)
  revalidatePath('/terceros')
  revalidatePath('/proyectos')
  return { id: data.id, nombre: data.nombre, contacto: data.contacto ?? null, ciudad: data.ciudad ?? null, direccion: data.direccion ?? null }
}

export async function actualizarTercero(formData: FormData) {
  const id        = formData.get('id') as string
  const comercial = txt(formData, 'comercial')
  if (!id)        throw new Error('ID requerido')
  if (!comercial) throw new Error('El comercial asignado es requerido')
  const { error } = await supabase.from('terceros').update({
    nombre:          txt(formData, 'nombre'),
    razon_social:    txt(formData, 'razon_social'),
    tipo_tercero:    txt(formData, 'tipo_tercero'),
    documento:       txt(formData, 'documento'),
    email:           txt(formData, 'email'),
    telefono:        txt(formData, 'telefono'),
    ciudad:          txt(formData, 'ciudad'),
    direccion:       txt(formData, 'direccion'),
    contacto:        txt(formData, 'contacto'),
    comercial,
    origen_cliente:  txt(formData, 'origen_cliente'),
    tipo_cliente:    txt(formData, 'tipo_cliente'),
    activo:          formData.getAll('activo').includes('true'),
  }).eq('id', id)
  if (error) throw new Error(error.message)
  revalidatePath('/terceros')
  revalidatePath('/proyectos')
}

export async function toggleActivoTercero(id: string, activo: boolean) {
  const { error } = await supabase.from('terceros').update({ activo }).eq('id', id)
  if (error) throw new Error(error.message)
  revalidatePath('/terceros')
}

// ── COMERCIALES (catálogo) ──────────────────────────────────────────────────
export async function crearComercial(formData: FormData) {
  const nombre = txt(formData, 'nombre')
  if (!nombre) throw new Error('El nombre es requerido')
  const alias    = txt(formData, 'alias')    || null
  const cargo    = txt(formData, 'cargo')    || null
  const telefono = txt(formData, 'telefono') || null
  const { error } = await supabase.from('comerciales').insert({ nombre, alias, cargo, telefono })
  if (error) throw new Error(error.message)
  revalidatePath('/configuracion')
}

export async function actualizarComercial(id: string, nombre: string, alias: string | null, cargo: string | null, telefono: string | null) {
  if (!nombre?.trim()) throw new Error('El nombre es requerido')
  const { error } = await supabase
    .from('comerciales')
    .update({ nombre: nombre.trim(), alias: alias || null, cargo: cargo || null, telefono: telefono || null })
    .eq('id', id)
  if (error) throw new Error(error.message)
  revalidatePath('/configuracion')
}

export async function toggleActivoComercial(id: string, activo: boolean) {
  const { error } = await supabase.from('comerciales').update({ activo }).eq('id', id)
  if (error) throw new Error(error.message)
  revalidatePath('/configuracion')
}

// ── CIUDADES (catálogo) ─────────────────────────────────────────────────────
export async function crearCiudad(formData: FormData) {
  const nombre = txt(formData, 'nombre')
  if (!nombre) throw new Error('El nombre es requerido')
  const { error } = await supabase.from('ciudades').insert({
    nombre,
    departamento: txt(formData, 'departamento'),
  })
  if (error) throw new Error(error.message)
  revalidatePath('/configuracion')
}

export async function toggleActivoCiudad(id: string, activo: boolean) {
  const { error } = await supabase.from('ciudades').update({ activo }).eq('id', id)
  if (error) throw new Error(error.message)
  revalidatePath('/configuracion')
}

// ── MARCAS (catálogo) ────────────────────────────────────────────────────────
export async function crearMarca(formData: FormData) {
  const nombre      = txt(formData, 'nombre')?.toUpperCase().trim()
  const pais_origen = txt(formData, 'pais_origen')?.trim() || ''
  const moneda      = txt(formData, 'moneda')?.trim() || 'USD'
  const margenRaw   = txt(formData, 'margen')
  const margen      = margenRaw ? parseFloat(margenRaw) : null
  if (!nombre) throw new Error('El nombre de la marca es requerido')
  const { error } = await supabase.from('marcas').insert({ nombre, pais_origen, moneda, margen })
  if (error) throw new Error(error.message)
  revalidatePath('/configuracion')
}

export async function actualizarMarca(id: string, nombre: string, pais_origen: string, moneda: string, margen: number | null) {
  if (!nombre?.trim()) throw new Error('El nombre es requerido')
  const { error } = await supabase
    .from('marcas')
    .update({ nombre: nombre.toUpperCase().trim(), pais_origen: pais_origen.trim(), moneda, margen })
    .eq('id', id)
  if (error) throw new Error(error.message)
  revalidatePath('/configuracion')
}

export async function toggleActivoMarca(id: string, activo: boolean) {
  const { error } = await supabase.from('marcas').update({ activo }).eq('id', id)
  if (error) throw new Error(error.message)
  revalidatePath('/configuracion')
}

export async function actualizarMonedaMarca(id: string, moneda: string) {
  const { error } = await supabase.from('marcas').update({ moneda }).eq('id', id)
  if (error) throw new Error(error.message)
  revalidatePath('/configuracion')
}

// ── CRM ────────────────────────────────────────────────────────────────────
export async function actualizarFaseCRM(cotizacionId: string, fase: string) {
  const { error } = await supabase
    .from('cotizaciones')
    .update({ fase_crm: fase })
    .eq('id', cotizacionId)
  if (error) throw new Error(error.message)
  revalidatePath('/ventas/proyectos')
}

export async function actualizarFaseProyecto(proyectoId: string, fase: string) {
  const { error } = await supabase
    .from('proyectos')
    .update({ fase_crm: fase })
    .eq('id', proyectoId)
  if (error) throw new Error(error.message)
  revalidatePath('/proyectos')
  revalidatePath('/ventas/proyectos')
}

export async function crearCRMActividad(formData: FormData) {
  const proyecto_id      = formData.get('proyecto_id') as string
  const tipo             = formData.get('tipo') as string
  const titulo           = formData.get('titulo') as string
  const descripcion      = formData.get('descripcion') as string | null
  const fecha            = formData.get('fecha') as string | null
  const referencia_texto = formData.get('referencia_texto') as string | null
  const usuario          = formData.get('usuario') as string | null

  if (!proyecto_id) throw new Error('proyecto_id requerido')
  if (!titulo?.trim()) throw new Error('El título es requerido')

  const { error } = await supabase.from('crm_actividades').insert({
    proyecto_id,
    tipo:             tipo || 'nota',
    titulo,
    descripcion:      descripcion || null,
    fecha:            fecha || new Date().toISOString(),
    referencia_texto: referencia_texto || null,
    usuario:          usuario || null,
  })
  if (error) throw new Error(error.message)
  revalidatePath('/ventas/proyectos')
}

// ── PROYECTOS ──────────────────────────────────────────────────────────────
export async function crearProyecto(formData: FormData): Promise<{ id: string; nombre: string; cliente_id: string | null; comercial: string | null }> {
  const nombre    = txt(formData, 'nombre')
  const comercial = txt(formData, 'comercial')
  if (!nombre)    throw new Error('El nombre del proyecto es requerido')
  if (!comercial) throw new Error('El comercial asignado es requerido')
  const codigo     = txt(formData, 'codigo') ?? genId('PROY')
  const cliente_id = txt(formData, 'cliente_id') || null
  const { data, error } = await supabase.from('proyectos').insert({
    id_proyecto:  codigo,
    codigo,
    nombre,
    cliente_id,
    comercial,
    ciudad:       txt(formData, 'ciudad'),
    direccion:    txt(formData, 'direccion'),
    responsable:  txt(formData, 'responsable'),
    estado:       txt(formData, 'estado') ?? 'ACTIVO',
    fecha_inicio: txt(formData, 'fecha_inicio'),
    fecha_fin:    txt(formData, 'fecha_fin'),
    activo:       true,
  })
  .select('id, nombre, cliente_id, comercial')
  .single()
  if (error) throw new Error(error.message)
  revalidatePath('/proyectos')
  return data
}

export async function actualizarProyecto(formData: FormData) {
  const id = formData.get('id') as string
  if (!id) throw new Error('ID requerido')
  const { error } = await supabase.from('proyectos').update({
    nombre:       txt(formData, 'nombre'),
    cliente_id:   txt(formData, 'cliente_id'),
    comercial:    txt(formData, 'comercial'),
    ciudad:       txt(formData, 'ciudad'),
    direccion:    txt(formData, 'direccion'),
    responsable:  txt(formData, 'responsable'),
    estado:       txt(formData, 'estado'),
    fase_crm:     txt(formData, 'fase_crm') || 'FASE_1',
    fecha_inicio: txt(formData, 'fecha_inicio'),
    fecha_fin:    txt(formData, 'fecha_fin'),
    activo:       formData.get('activo') === 'true',
  }).eq('id', id)
  if (error) throw new Error(error.message)
  revalidatePath('/proyectos')
}

// ── PRODUCTOS (crear nuevo) ────────────────────────────────────────────────
export async function crearProducto(formData: FormData) {
  const referencia = txt(formData, 'referencia')
  if (!referencia) throw new Error('La referencia es requerida')
  const existe = await supabase.from('productos').select('id').eq('referencia', referencia).single()
  if (existe.data) throw new Error(`La referencia "${referencia}" ya existe en el Maestro`)
  const rand = Math.floor(Math.random() * 9000 + 1000)
  const id_producto = `PROD_${Date.now()}_${rand}`
  const { error } = await supabase.from('productos').insert({
    id_producto,
    referencia,
    descripcion:         txt(formData, 'descripcion'),
    marca:               txt(formData, 'marca'),
    linea:               txt(formData, 'linea'),
    sublinea:            txt(formData, 'sublinea'),
    tipo_producto:       txt(formData, 'tipo_producto') ?? 'PRODUCTO',
    unidad_medida:       txt(formData, 'unidad_medida') ?? 'UND',
    pais_origen:         txt(formData, 'pais_origen'),
    tipo_abastecimiento: txt(formData, 'tipo_abastecimiento') ?? 'IMPORTADO',
    lead_time_dias:      Number(formData.get('lead_time_dias') || 0),
    moq:                 Number(formData.get('moq') || 0),
    costo_unitario:      Number(formData.get('costo_unitario') || 0) || null,
    precio_venta:        Number(formData.get('precio_venta') || 0) || null,
    moneda:              txt(formData, 'moneda') ?? 'COP',
    stock_min:           Number(formData.get('stock_min') || 0),
    stock_max:           Number(formData.get('stock_max') || 0),
    stock_seguridad:     Number(formData.get('stock_seguridad') || 0),
    permite_negativo:    formData.get('permite_negativo') === 'true',
    imagen_url:              txt(formData, 'imagen_url'),
    imagen_dimensiones_url:  txt(formData, 'imagen_dimensiones_url'),
    codigo_barras:           txt(formData, 'codigo_barras'),
    peso_volumen:            txt(formData, 'peso_volumen'),
    activo:                  true,
  })
  if (error) throw new Error(error.message)
  revalidatePath('/productos')
}

// ── VISITAS TÉCNICAS ─────────────────────────────────────────────────────────

export async function crearVisitaTecnica(formData: FormData) {
  const tecnico           = txt(formData, 'tecnico')
  const fecha_visita      = txt(formData, 'fecha_visita')
  const comercial_solicita = txt(formData, 'comercial_solicita')

  if (!tecnico)            throw new Error('El técnico asignado es requerido')
  if (!fecha_visita)       throw new Error('La fecha de visita es requerida')
  if (!comercial_solicita) throw new Error('El comercial que solicita es requerido')

  const cliente_id    = txt(formData, 'cliente_id')
  const proyecto_id   = txt(formData, 'proyecto_id')
  const cotizacion_id = txt(formData, 'cotizacion_id')

  const { error } = await supabase.from('visitas_tecnicas').insert({
    fecha_visita,
    hora_inicio:       txt(formData, 'hora_inicio'),
    hora_fin:          txt(formData, 'hora_fin'),
    cliente_id:        cliente_id    || null,
    proyecto_id:       proyecto_id   || null,
    cotizacion_id:     cotizacion_id || null,
    tecnico,
    tipo_visita:       txt(formData, 'tipo_visita') || 'Instalación',
    direccion:         txt(formData, 'direccion'),
    ciudad:            txt(formData, 'ciudad'),
    descripcion:       txt(formData, 'descripcion'),
    observaciones:     txt(formData, 'observaciones'),
    estado:            'Programada',
    comercial_solicita,
  })

  if (error) throw new Error(error.message)
  revalidatePath('/ventas/visitas')
}

export async function actualizarEstadoVisita(formData: FormData) {
  const id     = txt(formData, 'id')
  const estado = txt(formData, 'estado')
  if (!id || !estado) return

  const { error } = await supabase
    .from('visitas_tecnicas')
    .update({ estado })
    .eq('id', id)

  if (error) throw new Error(error.message)
  revalidatePath('/ventas/visitas')
}

export async function actualizarVisitaTecnica(formData: FormData) {
  const id = txt(formData, 'id')
  if (!id) throw new Error('ID requerido')

  const { error } = await supabase.from('visitas_tecnicas').update({
    fecha_visita:      txt(formData, 'fecha_visita'),
    hora_inicio:       txt(formData, 'hora_inicio'),
    hora_fin:          txt(formData, 'hora_fin'),
    cliente_id:        txt(formData, 'cliente_id')    || null,
    proyecto_id:       txt(formData, 'proyecto_id')   || null,
    cotizacion_id:     txt(formData, 'cotizacion_id') || null,
    tecnico:           txt(formData, 'tecnico'),
    tipo_visita:       txt(formData, 'tipo_visita'),
    direccion:         txt(formData, 'direccion'),
    ciudad:            txt(formData, 'ciudad'),
    descripcion:       txt(formData, 'descripcion'),
    observaciones:     txt(formData, 'observaciones'),
    estado:            txt(formData, 'estado'),
    comercial_solicita: txt(formData, 'comercial_solicita'),
  }).eq('id', id)

  if (error) throw new Error(error.message)
  revalidatePath('/ventas/visitas')
}

// ── SOLICITUDES DE MUESTRA ──────────────────────────────────────────────────
export async function crearSolicitudMuestra(formData: FormData) {
  const fecha   = new Date().toISOString().slice(0,10).replace(/-/g,'')
  const rand    = Math.random().toString(36).substr(2,4).toUpperCase()
  const numero  = `MUE-${fecha}-${rand}`

  const proyecto_id     = txt(formData, 'proyecto_id')               || null
  const proyecto_nombre = txt(formData, 'proyecto_nombre')
  const producto_id     = txt(formData, 'producto_id')               || null
  const producto_nombre = txt(formData, 'producto_nombre')
  const bodega          = txt(formData, 'bodega')                    || null
  const observaciones   = txt(formData, 'observaciones')             || null
  const usuario         = txt(formData, 'usuario')                   || null
  const fecha_envio     = txt(formData, 'fecha_envio')               || null
  const fecha_dev_esp   = txt(formData, 'fecha_devolucion_esperada') || null
  const cantidad        = parseFloat(formData.get('cantidad') as string)

  if (!producto_nombre) throw new Error('El producto es requerido')
  if (isNaN(cantidad) || cantidad <= 0) throw new Error('La cantidad debe ser mayor a 0')

  const { error } = await supabase.from('solicitudes_muestras').insert({
    numero,
    proyecto_id,
    proyecto_nombre,
    producto_id,
    producto_nombre,
    cantidad,
    bodega,
    observaciones,
    usuario,
    fecha_envio:               fecha_envio || new Date().toISOString().slice(0,10),
    fecha_devolucion_esperada: fecha_dev_esp || null,
    estado: 'enviada',
  })
  if (error) throw new Error(error.message)
  revalidatePath('/ventas/muestras')
}

export async function actualizarEstadoMuestra(id: string, estado: string, fecha_devolucion_real?: string) {
  const update: Record<string, unknown> = { estado }
  if (fecha_devolucion_real) update.fecha_devolucion_real = fecha_devolucion_real
  const { error } = await supabase
    .from('solicitudes_muestras')
    .update(update)
    .eq('id', id)
  if (error) throw new Error(error.message)
  revalidatePath('/ventas/muestras')
}

// ── SOLICITUDES COMERCIALES / INSTALACIÓN ─────────────────────────────────────

export async function crearSolicitud(formData: FormData) {
  const tipo = (formData.get('tipo') as string) ?? 'COMERCIAL'
  const fecha   = new Date().toISOString().slice(0,10).replace(/-/g,'')
  const rand    = Math.random().toString(36).substr(2,4).toUpperCase()
  const prefijo = tipo === 'INSTALACION' ? 'SOL-INS' : 'SOL-COM'
  const numero  = `${prefijo}-${fecha}-${rand}`

  const payload: Record<string, any> = {
    numero,
    tipo,
    estado:       txt(formData, 'estado')     || 'Pendiente',
    prioridad:    txt(formData, 'prioridad')  || 'Media',
    fecha:        txt(formData, 'fecha')      || new Date().toISOString().slice(0,10),
    nombre_cliente: txt(formData, 'nombre_cliente'),
    comercial:    txt(formData, 'comercial'),
    proyecto:     txt(formData, 'proyecto'),
    descripcion:  txt(formData, 'descripcion'),
    observaciones:txt(formData, 'observaciones'),
    cotizacion_numero: txt(formData, 'cotizacion_numero'),
  }

  // Cliente vinculado (opcional)
  const clienteId = txt(formData, 'cliente_id')
  if (clienteId) payload.cliente_id = clienteId

  // Campos exclusivos de instalación
  if (tipo === 'INSTALACION') {
    payload.direccion        = txt(formData, 'direccion')
    payload.ciudad           = txt(formData, 'ciudad')
    payload.tipo_instalacion = txt(formData, 'tipo_instalacion')
    payload.fecha_visita     = txt(formData, 'fecha_visita') || null
  }

  const { error } = await supabase.from('solicitudes').insert(payload)
  if (error) throw new Error(error.message)
  revalidatePath('/ventas/solicitudes')
}

export async function actualizarSolicitud(id: string, campos: Record<string, any>) {
  if (!id) throw new Error('ID requerido')
  const { error } = await supabase
    .from('solicitudes')
    .update({ ...campos, updated_at: new Date().toISOString() })
    .eq('id', id)
  if (error) throw new Error(error.message)
  revalidatePath('/ventas/solicitudes')
}

export async function eliminarSolicitud(id: string) {
  if (!id) throw new Error('ID requerido')
  const { error } = await supabase.from('solicitudes').delete().eq('id', id)
  if (error) throw new Error(error.message)
  revalidatePath('/ventas/solicitudes')
}

// ── Garantías ─────────────────────────────────────────────────────────────────
export async function crearGarantia(formData: FormData) {
  const { data: maxRow } = await supabase
    .from('garantias')
    .select('numero')
    .order('created_at', { ascending: false })
    .limit(1)
    .single()

  let siguiente = 1
  if (maxRow?.numero) {
    const match = String(maxRow.numero).match(/(\d+)$/)
    if (match) siguiente = parseInt(match[1]) + 1
  }
  const numero = `GAR-${String(siguiente).padStart(4, '0')}`

  const payload: Record<string, any> = {
    numero,
    fecha:             formData.get('fecha') || new Date().toISOString().slice(0, 10),
    estado:            formData.get('estado') || 'Recibida',
    prioridad:         formData.get('prioridad') || 'Media',
    descripcion:       formData.get('descripcion'),
    cliente_id:        formData.get('cliente_id') || null,
    nombre_cliente:    formData.get('nombre_cliente') || null,
    comercial:         formData.get('comercial') || null,
    cotizacion_numero: formData.get('cotizacion_numero') || null,
    diagnostico:       formData.get('diagnostico') || null,
    tecnico:           formData.get('tecnico') || null,
    fecha_cierre:      formData.get('fecha_cierre') || null,
    observaciones:     formData.get('observaciones') || null,
  }

  const { error } = await supabase.from('garantias').insert(payload)
  if (error) throw new Error(error.message)
  revalidatePath('/ventas/post-ventas')
}

export async function actualizarGarantia(id: string, campos: Record<string, any>) {
  if (!id) throw new Error('ID requerido')
  const { error } = await supabase.from('garantias').update(campos).eq('id', id)
  if (error) throw new Error(error.message)
  revalidatePath('/ventas/post-ventas')
}

export async function eliminarGarantia(id: string) {
  if (!id) throw new Error('ID requerido')
  const { error } = await supabase.from('garantias').delete().eq('id', id)
  if (error) throw new Error(error.message)
  revalidatePath('/ventas/post-ventas')
}

// ── Ticker de avisos ──────────────────────────────────────────────────────────
export async function agregarTickerMensaje(mensaje: string) {
  const { data: maxRow } = await supabase
    .from('ticker_mensajes')
    .select('orden')
    .order('orden', { ascending: false })
    .limit(1)
    .single()

  const orden = maxRow ? (maxRow.orden ?? 0) + 1 : 1

  const { data, error } = await supabase
    .from('ticker_mensajes')
    .insert({ mensaje, orden, activo: true })
    .select('id, mensaje, orden')
    .single()

  if (error) throw new Error(error.message)
  revalidatePath('/chat')
  return data as { id: string; mensaje: string; orden: number }
}

export async function eliminarTickerMensaje(id: string) {
  const { error } = await supabase
    .from('ticker_mensajes')
    .delete()
    .eq('id', id)
  if (error) throw new Error(error.message)
  revalidatePath('/chat')
}

export async function actualizarTickerMensaje(id: string, mensaje: string) {
  const { error } = await supabase
    .from('ticker_mensajes')
    .update({ mensaje })
    .eq('id', id)
  if (error) throw new Error(error.message)
  revalidatePath('/chat')
}

// ══════════════════════════════════════════════════════════════════════════════
// APROBACIÓN ABASTECIMIENTO (FSM)
// ══════════════════════════════════════════════════════════════════════════════

/** Aprueba un pedido FSM desde el área de abastecimiento */
export async function aprobarPedidoAbastecimiento(id: string) {
  if (!id) throw new Error('ID de pedido requerido')

  // ── 1. Obtener datos del pedido ──────────────────────────────────────────
  const { data: pedido, error: errPedido } = await supabase
    .from('pedidos')
    .select('id, numero_fsm, nombre_proyecto')
    .eq('id', id)
    .single()
  if (errPedido || !pedido) throw new Error('Pedido no encontrado')

  // ── 2. Obtener líneas del FSM ────────────────────────────────────────────
  const { data: lineas, error: errLineas } = await supabase
    .from('pedidos_detalle')
    .select('id, referencia, cantidad')
    .eq('pedido_id', id)
  if (errLineas) throw new Error(errLineas.message)
  if (!lineas || lineas.length === 0) {
    // Sin líneas: aprobar directo sin reservas
    await supabase.from('pedidos').update({
      estado_abastecimiento:  'Aprobado',
      motivo_rechazo_abast:   null,
      fecha_aprobacion_abast: new Date().toISOString(),
      estado:                 'En proceso',
    }).eq('id', id)
    revalidatePath('/aprobacion-fsm')
    revalidatePath('/ventas')
    revalidatePath(`/ventas/pedidos/${id}`)
    return
  }

  // ── 3. Obtener stock disponible de cada referencia ───────────────────────
  const referencias = [...new Set(lineas.map(l => l.referencia))]
  const { data: invRows } = await supabase
    .from('inventario_resumen')
    .select('referencia, cantidad_disponible')
    .in('referencia', referencias)

  // Mapa: referencia → disponible en este momento
  // NOTA: usamos un mapa mutable para descontar lo que ya reservamos en este
  // mismo proceso (caso de varias líneas con la misma referencia en un FSM)
  const stockDisp: Record<string, number> = {}
  ;(invRows ?? []).forEach(r => {
    stockDisp[r.referencia] = Math.max(0, Number(r.cantidad_disponible ?? 0))
  })

  // ── 4. Para cada línea: calcular reserva y brecha ────────────────────────
  const hoy = new Date().toISOString().slice(0, 10)
  const reservasNuevas: object[]    = []
  const actualizacionesLinea: { id: string; estado_linea: string; cantidad_reservada: number; cantidad_por_comprar: number }[] = []

  for (const linea of lineas) {
    const demanda    = Number(linea.cantidad)
    const disponible = stockDisp[linea.referencia] ?? 0
    const reservar   = Math.min(demanda, disponible)
    const aComprar   = Math.max(0, demanda - reservar)

    // Descontar del disponible para líneas siguientes de la misma referencia
    stockDisp[linea.referencia] = Math.max(0, disponible - reservar)

    // Estado de la línea
    let estado_linea: string
    if (reservar === demanda)  estado_linea = 'RESERVADO'
    else if (reservar > 0)     estado_linea = 'PARCIAL'
    else                       estado_linea = 'PENDIENTE_COMPRA'

    // Si hay algo que reservar → crear reserva real
    if (reservar > 0) {
      reservasNuevas.push({
        id_reserva:  genId('RES'),
        proyecto:    pedido.nombre_proyecto,
        producto:    linea.referencia,
        descripcion: `FSM ${pedido.numero_fsm}`,
        cantidad:    reservar,
        estado:      'ACTIVA',
        fecha:       hoy,
        context:     `fsm:${id}`,
        pedido_id:   id,
      })
    }

    actualizacionesLinea.push({
      id:                   linea.id,
      estado_linea,
      cantidad_reservada:   reservar,
      cantidad_por_comprar: aComprar,
    })
  }

  // ── 5. Insertar reservas en bloque ───────────────────────────────────────
  if (reservasNuevas.length > 0) {
    const { error: errRes } = await supabase.from('reservas').insert(reservasNuevas)
    if (errRes) throw new Error(`Error creando reservas: ${errRes.message}`)
  }

  // ── 6. Actualizar estado de cada línea ───────────────────────────────────
  for (const upd of actualizacionesLinea) {
    await supabase
      .from('pedidos_detalle')
      .update({
        estado_linea:          upd.estado_linea,
        cantidad_reservada:    upd.cantidad_reservada,
        cantidad_por_comprar:  upd.cantidad_por_comprar,
      })
      .eq('id', upd.id)
  }

  // ── 7. Aprobar el pedido ─────────────────────────────────────────────────
  const { error } = await supabase
    .from('pedidos')
    .update({
      estado_abastecimiento:  'Aprobado',
      motivo_rechazo_abast:   null,
      fecha_aprobacion_abast: new Date().toISOString(),
    })
    .eq('id', id)
  if (error) throw new Error(error.message)

  // ── 8. Actualizar estado de proceso automáticamente ─────────────────────
  // Si todas las líneas quedaron 100% reservadas → Completado
  // Si hay líneas pendientes de compra o parciales → En proceso
  const todasReservadas = actualizacionesLinea.every(l => l.estado_linea === 'RESERVADO')
  await supabase
    .from('pedidos')
    .update({ estado: todasReservadas ? 'Completado' : 'En proceso' })
    .eq('id', id)

  revalidatePath('/aprobacion-fsm')
  revalidatePath('/ventas')
  revalidatePath('/compras')
  revalidatePath(`/ventas/pedidos/${id}`)
}

/** Rechaza un pedido FSM desde el área de abastecimiento, con motivo */
export async function rechazarPedidoAbastecimiento(id: string, motivo: string) {
  if (!id)     throw new Error('ID de pedido requerido')
  if (!motivo?.trim()) throw new Error('Motivo de rechazo requerido')

  const { error } = await supabase
    .from('pedidos')
    .update({
      estado_abastecimiento:  'Rechazado',
      motivo_rechazo_abast:   motivo.trim(),
      fecha_aprobacion_abast: null,
      estado:                 'Cancelado',
    })
    .eq('id', id)

  if (error) throw new Error(error.message)

  revalidatePath('/aprobacion-fsm')
  revalidatePath('/ventas')
  revalidatePath(`/ventas/pedidos/${id}`)
}

// ══════════════════════════════════════════════════════════════════════════════
// ÓRDENES DE COMPRA — FASE 2
// ══════════════════════════════════════════════════════════════════════════════

export interface LineaOCInput {
  referencia:     string
  descripcion:    string | null
  unidad_medida:  string | null
  cantidad:       number
  costo_unitario: number | null
  moneda:         string | null
  fsm_numeros:    string[]
}

/**
 * Convierte una sugerencia de compra en una Orden de Compra firme (estado Borrador).
 * Una OC por proveedor. Las líneas quedan en estado 'Pendiente'.
 * El número de OC sigue el patrón OC-AAAAMMDD-XXXX.
 */
export async function crearOrdenCompra(payload: {
  proveedor: string
  lineas:    LineaOCInput[]
  trm?:                      number | null   // TRM COP/USD al crear la OC
  trm_eur?:                  number | null   // TRM COP/EUR al crear la OC
  fecha_estimada_entrega?:   string | null
  fecha_compromiso_cliente?: string | null
  observaciones?: string | null
  proyecto_nombre?: string | null
  condiciones_pago?: string | null
}): Promise<{ numero_oc: string; id: string }> {
  if (!payload.proveedor?.trim())  throw new Error('Proveedor requerido')
  if (!payload.lineas?.length)     throw new Error('Debe incluir al menos una línea')

  const lineasValidas = payload.lineas.filter(l => l.cantidad > 0)
  if (!lineasValidas.length) throw new Error('Todas las cantidades son cero')

  const numero_oc     = genId('OC')
  const monedaDefault = lineasValidas[0]?.moneda ?? 'COP'
  const total         = lineasValidas.reduce(
    (s, l) => s + (l.costo_unitario ?? 0) * l.cantidad, 0
  )

  // 1. Cabecera de la OC
  const { data: oc, error: errOC } = await supabase
    .from('ordenes_compra')
    .insert({
      numero_oc,
      proveedor:               payload.proveedor.trim(),
      estado:                  'Borrador',
      total_estimado:           total > 0 ? total : null,
      moneda:                   monedaDefault,
      trm:                      payload.trm     ?? null,
      trm_eur:                  payload.trm_eur ?? null,
      fecha_estimada_entrega:   payload.fecha_estimada_entrega ?? null,
      fecha_compromiso_cliente: payload.fecha_compromiso_cliente ?? null,
      observaciones:            payload.observaciones?.trim() ?? null,
      proyecto_nombre:          payload.proyecto_nombre?.trim() ?? null,
      condiciones_pago:         payload.condiciones_pago?.trim() ?? null,
      usuario:                 'sistema',
    })
    .select('id, numero_oc')
    .single()
  if (errOC || !oc) throw new Error(errOC?.message ?? 'Error creando OC')

  // 2. Líneas
  const lineasDB = lineasValidas.map(l => ({
    orden_compra_id:    oc.id,
    referencia:         l.referencia,
    descripcion:        l.descripcion,
    unidad_medida:      l.unidad_medida,
    cantidad_solicitada: l.cantidad,
    cantidad_recibida:  0,
    costo_unitario:     l.costo_unitario,
    moneda:             l.moneda ?? 'COP',
    subtotal:           l.costo_unitario ? l.costo_unitario * l.cantidad : null,
    fsm_numeros:        l.fsm_numeros,
    estado_linea_oc:    'Pendiente',
  }))

  const { error: errLineas } = await supabase
    .from('ordenes_compra_detalle')
    .insert(lineasDB)
  if (errLineas) throw new Error(`Error creando líneas OC: ${errLineas.message}`)

  // 3. Marcar líneas de pedidos_detalle como EN_OC para que desaparezcan de sugerencias
  await marcarLineasPedidoEnOC(lineasValidas, 'EN_OC')

  revalidatePath('/compras')
  revalidatePath('/compras/ordenes')
  return { numero_oc: oc.numero_oc, id: oc.id }
}

/**
 * Elimina una Orden de Compra en estado Borrador.
 * Revierte el estado_linea de pedidos_detalle a PENDIENTE_COMPRA
 * para que las referencias vuelvan a aparecer en sugerencias de compras.
 */
export async function eliminarOrdenCompraBorrador(ocId: string): Promise<void> {
  if (!ocId) throw new Error('ID de OC requerido')

  // 1. Verificar que la OC exista y esté en Borrador
  const { data: oc, error: errOC } = await supabase
    .from('ordenes_compra')
    .select('id, estado, numero_oc')
    .eq('id', ocId)
    .single()

  if (errOC || !oc) throw new Error('Orden de compra no encontrada')
  if (oc.estado !== 'Borrador') throw new Error('Solo se pueden eliminar órdenes en estado Borrador')

  // 2. Recuperar líneas para revertir estado en pedidos_detalle
  const { data: lineas } = await supabase
    .from('ordenes_compra_detalle')
    .select('referencia, fsm_numeros')
    .eq('orden_compra_id', ocId)

  // 3. Revertir estado_linea → PENDIENTE_COMPRA para que vuelvan a sugerencias
  if (lineas && lineas.length > 0) {
    const lineasInput = lineas.map((l: any) => ({
      referencia:    l.referencia,
      cantidad:      1, // solo se usa para iterar referencias
      fsm_numeros:   l.fsm_numeros ?? [],
      moneda:        'COP',
    }))
    await marcarLineasPedidoEnOC(lineasInput as LineaOCInput[], 'PENDIENTE_COMPRA')
  }

  // 4. Eliminar líneas de la OC
  const { error: errLineas } = await supabase
    .from('ordenes_compra_detalle')
    .delete()
    .eq('orden_compra_id', ocId)
  if (errLineas) throw new Error(`Error eliminando líneas: ${errLineas.message}`)

  // 5. Eliminar cabecera de la OC
  const { error: errDel } = await supabase
    .from('ordenes_compra')
    .delete()
    .eq('id', ocId)
  if (errDel) throw new Error(`Error eliminando OC: ${errDel.message}`)

  revalidatePath('/compras')
  revalidatePath('/operaciones/ordenes-compra')
}

/**
 * Actualiza estado_linea en pedidos_detalle para las referencias/FSMs de una OC.
 * Se usa al crear (→ EN_OC) y al cancelar (→ PENDIENTE_COMPRA).
 */
async function marcarLineasPedidoEnOC(
  lineas: LineaOCInput[],
  nuevoEstado: 'EN_OC' | 'PENDIENTE_COMPRA'
): Promise<void> {
  // Recopilar todos los FSM numbers únicos con sus referencias
  const fsmPorRef: Record<string, Set<string>> = {}
  for (const l of lineas) {
    if (!fsmPorRef[l.referencia]) fsmPorRef[l.referencia] = new Set()
    ;(l.fsm_numeros ?? []).forEach(f => fsmPorRef[l.referencia].add(f))
  }

  const todosLosFSMs = [...new Set(lineas.flatMap(l => l.fsm_numeros ?? []))]
  if (todosLosFSMs.length === 0) return

  // Obtener IDs de pedidos a partir de numero_fsm
  const { data: pedidos } = await supabase
    .from('pedidos')
    .select('id, numero_fsm')
    .in('numero_fsm', todosLosFSMs)

  if (!pedidos?.length) return

  const pedidoIdPorFSM: Record<string, string> = {}
  pedidos.forEach((p: any) => { pedidoIdPorFSM[p.numero_fsm] = p.id })

  // Para cada referencia, actualizar las líneas de pedidos_detalle asociadas
  for (const [referencia, fsms] of Object.entries(fsmPorRef)) {
    const pedidoIds = [...fsms]
      .map(f => pedidoIdPorFSM[f])
      .filter(Boolean)
    if (!pedidoIds.length) continue

    await supabase
      .from('pedidos_detalle')
      .update({ estado_linea: nuevoEstado })
      .eq('referencia', referencia)
      .in('pedido_id', pedidoIds)
      .in('estado_linea',
        nuevoEstado === 'EN_OC'
          ? ['PENDIENTE_COMPRA', 'PARCIAL', 'PENDIENTE']
          : ['EN_OC']
      )
  }
}

// ══════════════════════════════════════════════════════════════════════════════
// FASE 3 — SEGUIMIENTO DE ÓRDENES DE COMPRA
// ══════════════════════════════════════════════════════════════════════════════

/**
 * Actualiza la cantidad recibida de una línea de OC.
 * Trigger automático: si todas las líneas están completadas, cambia OC a RECIBIDA.
 */
export async function actualizarRecepcionLinea(payload: {
  linea_id: string
  cantidad_recibida: number
  estado_linea_oc: 'Pendiente' | 'Parcial' | 'Completada' | 'Cancelada'
  observaciones?: string
}): Promise<void> {
  if (!payload.linea_id) throw new Error('ID de línea requerido')
  if (payload.cantidad_recibida < 0) throw new Error('Cantidad no puede ser negativa')

  // 0. Leer estado PREVIO de la línea (para calcular delta y costo)
  const { data: lineaPrev } = await supabase
    .from('ordenes_compra_detalle')
    .select('orden_compra_id, cantidad_solicitada, cantidad_recibida, referencia, fsm_numeros, costo_unitario, descripcion')
    .eq('id', payload.linea_id)
    .single()

  // 1. Actualizar línea
  const { error: errUpd } = await supabase
    .from('ordenes_compra_detalle')
    .update({
      cantidad_recibida: payload.cantidad_recibida,
      estado_linea_oc: payload.estado_linea_oc,
    })
    .eq('id', payload.linea_id)
  if (errUpd) throw new Error(errUpd.message)

  // 2. Obtener orden_compra_id, referencia, fsm_numeros y moneda de la línea
  const { data: linea, error: errLinea } = await supabase
    .from('ordenes_compra_detalle')
    .select('orden_compra_id, cantidad_solicitada, referencia, fsm_numeros, costo_unitario, moneda')
    .eq('id', payload.linea_id)
    .single()
  if (errLinea || !linea) throw new Error('Línea no encontrada')

  // 2b. Si hubo un incremento real de cantidad recibida → registrar movimiento RECEPCION
  const cantPrev  = Number(lineaPrev?.cantidad_recibida ?? 0)
  const cantNueva = Number(payload.cantidad_recibida)
  const delta     = cantNueva - cantPrev

  if (delta > 0) {
    const costoOCNativo = Number(linea.costo_unitario ?? lineaPrev?.costo_unitario ?? 0)

    // Obtener número de OC y ambas TRM (USD y EUR)
    const { data: oc } = await supabase
      .from('ordenes_compra')
      .select('numero_oc, ubicacion_destino, trm, trm_eur')
      .eq('id', linea.orden_compra_id)
      .single()

    // Usar la moneda de la línea (no de la OC) para seleccionar la TRM correcta
    const lineaMoneda: string = (linea as any).moneda ?? 'COP'
    const ocTRM = lineaMoneda === 'EUR'
      ? (Number((oc as any)?.trm_eur ?? 0) || 0)
      : (Number((oc as any)?.trm    ?? 0) || 0)

    // ── Convertir costo a COP antes del promedio ponderado ────────────────
    // Si la línea está en moneda extranjera (USD, EUR…) y la OC tiene TRM
    // registrada, multiplicamos para obtener el costo real en COP.
    // Ejemplo: $100 USD × TRM 4.200 = $420.000 COP por unidad.
    // El costo_promedio SIEMPRE se almacena en COP.
    const costoEnCOP = (lineaMoneda !== 'COP' && ocTRM > 0)
      ? costoOCNativo * ocTRM
      : costoOCNativo

    // Guardar el movimiento RECEPCION con el costo ya en COP
    await supabase.from('movimientos').insert({
      id_evento:         genId('MOV'),
      fecha:             new Date().toISOString(),
      tipo_movimiento:   'RECEPCION',
      referencia:        linea.referencia,
      cantidad:          delta,
      ubicacion_destino: (oc as any)?.ubicacion_destino ?? null,
      context:           `OC ${(oc as any)?.numero_oc ?? linea.orden_compra_id}`,
      costo_unitario:    costoEnCOP > 0 ? costoEnCOP : null,   // en COP
      usuario:           'sistema',
    })

    // ── Actualizar costo_promedio (nativo) y costo_promedio_cop (COP) ────────
    //
    // Se guardan dos promedios ponderados:
    //   costo_promedio     → en la moneda nativa de la OC (USD, EUR, COP)
    //   costo_promedio_cop → siempre en pesos colombianos
    //
    // Fórmula aplicada a ambos:
    //   (stock_anterior × costo_anterior + delta × costo_nuevo) / (stock_anterior + delta)
    if (costoOCNativo > 0) {
      const { data: inv } = await supabase
        .from('inventario_resumen')
        .select('cantidad_total')
        .eq('referencia', linea.referencia)
        .maybeSingle()
      const { data: prod } = await supabase
        .from('productos')
        .select('costo_promedio, costo_promedio_cop, trm_compra')
        .eq('referencia', linea.referencia)
        .maybeSingle()

      const stockActual   = Number(inv?.cantidad_total ?? 0)
      const stockAnterior = Math.max(0, stockActual - delta)

      // ─ Promedio ponderado en moneda NATIVA ──────────────────────────────
      const costoNativoActual   = Number(prod?.costo_promedio ?? costoOCNativo)
      const nuevoPromedioNativo = stockAnterior === 0
        ? costoOCNativo
        : (stockAnterior * costoNativoActual + delta * costoOCNativo) / (stockAnterior + delta)

      // ─ Promedio ponderado en COP ─────────────────────────────────────────
      // Si costo_promedio_cop ya existe (nueva arq.) → usarlo directamente.
      // Si es un dato antiguo sin costo_promedio_cop → estimar con trm_compra o TRM de la OC.
      const copAlmacenado  = Number((prod as any)?.costo_promedio_cop ?? 0)
      const trmGuardada    = Number((prod as any)?.trm_compra         ?? 0)
      const costoActualCOP = copAlmacenado > 0
        ? copAlmacenado
        : lineaMoneda !== 'COP'
          ? costoNativoActual * (trmGuardada > 0 ? trmGuardada : (ocTRM > 0 ? ocTRM : 1))
          : costoNativoActual   // producto en COP: nativo = COP

      const nuevoPromedioCOP = stockAnterior === 0
        ? costoEnCOP
        : (stockAnterior * costoActualCOP + delta * costoEnCOP) / (stockAnterior + delta)

      // Guardamos trm_compra para trazabilidad (OC en moneda extranjera)
      const updateProd: Record<string, unknown> = {
        costo_promedio:     Math.round(nuevoPromedioNativo * 100) / 100,
        costo_promedio_cop: Math.round(nuevoPromedioCOP    * 100) / 100,
      }
      if (lineaMoneda !== 'COP' && ocTRM > 0) {
        updateProd.trm_compra = ocTRM
      }

      await supabase
        .from('productos')
        .update(updateProd)
        .eq('referencia', linea.referencia)
    }
  }

  // 3. Verificar completitud y actualizar estado OC
  await detectarYActualizarEstadoOC(linea.orden_compra_id)

  // 4. Si la línea OC quedó completada, actualizar líneas FSM y revisar estado FSM
  if (payload.estado_linea_oc === 'Completada') {
    await actualizarEstadoFSMsTrasPedidoOC(
      linea.referencia,
      linea.fsm_numeros ?? [],
    )
  }

  revalidatePath('/compras/ordenes')
  revalidatePath(`/compras/oc-detalle/${linea.orden_compra_id}`)
  revalidatePath(`/operaciones/ordenes-compra/${linea.orden_compra_id}`)
  revalidatePath('/operaciones/ordenes-compra')
}

/**
 * Cuando una línea de OC se marca como Completada, actualiza en pedidos_detalle
 * las líneas de los FSMs vinculados de EN_OC → RESERVADO para esa referencia.
 * Luego, si todas las líneas de un FSM quedan RESERVADO, lo marca como Completado.
 */
async function actualizarEstadoFSMsTrasPedidoOC(
  referencia: string,
  fsmNumeros: string[],
): Promise<void> {
  if (!fsmNumeros.length) return

  // 1. Resolver numero_fsm → pedido UUID
  const { data: pedidos } = await supabase
    .from('pedidos')
    .select('id, numero_fsm')
    .in('numero_fsm', fsmNumeros)
  if (!pedidos?.length) return

  const pedidoIds = (pedidos as any[]).map((p: any) => p.id)

  // 2. Marcar EN_OC → RESERVADO para esta referencia en los FSMs afectados
  await supabase
    .from('pedidos_detalle')
    .update({ estado_linea: 'RESERVADO' })
    .eq('referencia', referencia)
    .in('pedido_id', pedidoIds)
    .eq('estado_linea', 'EN_OC')

  // 3. Por cada FSM verificar si todas sus líneas son RESERVADO → Completado
  for (const pedido of pedidos as any[]) {
    const { data: lineasFSM } = await supabase
      .from('pedidos_detalle')
      .select('estado_linea')
      .eq('pedido_id', pedido.id)
    if (!lineasFSM?.length) continue

    const todasReservadas = (lineasFSM as any[]).every((l: any) => l.estado_linea === 'RESERVADO')
    if (todasReservadas) {
      await supabase
        .from('pedidos')
        .update({ estado: 'Completado' })
        .eq('id', pedido.id)
        .neq('estado', 'Cancelado')   // no reactivar una FSM cancelada
      revalidatePath(`/ventas/pedidos/${pedido.id}`)
      revalidatePath('/ventas')
    }
  }
}

/**
 * Detecta automáticamente el estado de entregas de una OC y actualiza su estado:
 * - Si todas las líneas están al 100% → 'Recibida'
 * - Si al menos una línea tiene cantidad_recibida > 0 pero no todas completas → 'Entrega Parcial'
 */
async function detectarYActualizarEstadoOC(orden_compra_id: string): Promise<void> {
  const { data: lineas, error: errLineas } = await supabase
    .from('ordenes_compra_detalle')
    .select('id, cantidad_solicitada, cantidad_recibida')
    .eq('orden_compra_id', orden_compra_id)
  if (errLineas || !lineas || lineas.length === 0) return

  const { data: oc, error: errOC } = await supabase
    .from('ordenes_compra')
    .select('estado')
    .eq('id', orden_compra_id)
    .single()
  if (errOC || !oc) return

  // No modificar si ya está Recibida o Cancelada
  if (oc.estado === 'Recibida' || oc.estado === 'Cancelada') return

  const todasCompletas  = lineas.every(l => Number(l.cantidad_recibida) >= Number(l.cantidad_solicitada))
  const algunaRecibida  = lineas.some(l => Number(l.cantidad_recibida) > 0)

  let nuevoEstado: string | null = null
  let motivo = ''

  if (todasCompletas) {
    nuevoEstado = 'Recibida'
    motivo = 'Todas las líneas completadas automáticamente'
  } else if (algunaRecibida && oc.estado !== 'Entrega Parcial') {
    nuevoEstado = 'Entrega Parcial'
    motivo = 'Entrega parcial registrada automáticamente'
  }

  if (!nuevoEstado) return

  const estadoAnterior = oc.estado
  await supabase.from('ordenes_compra').update({ estado: nuevoEstado }).eq('id', orden_compra_id)
  await supabase.from('ordenes_compra_historial').insert({
    orden_compra_id,
    estado_anterior: estadoAnterior,
    estado_nuevo:    nuevoEstado,
    usuario:         'sistema',
    motivo,
  })
}

/**
 * Cambia el estado de una OC e inserta un registro en el historial.
 */
export async function cambiarEstadoOC(payload: {
  orden_compra_id: string
  nuevo_estado: 'Enviada' | 'Confirmada' | 'En Tránsito' | 'Cancelada'
  motivo?: string
}): Promise<void> {
  if (!payload.orden_compra_id) throw new Error('ID de OC requerido')
  if (!payload.nuevo_estado) throw new Error('Nuevo estado requerido')

  // 1. Obtener estado actual
  const { data: oc, error: errOC } = await supabase
    .from('ordenes_compra')
    .select('estado')
    .eq('id', payload.orden_compra_id)
    .single()
  if (errOC || !oc) throw new Error('OC no encontrada')

  const estadoAnterior = oc.estado

  // 2. Actualizar estado
  const { error: errUpd } = await supabase
    .from('ordenes_compra')
    .update({ estado: payload.nuevo_estado })
    .eq('id', payload.orden_compra_id)
  if (errUpd) throw new Error(errUpd.message)

  // 2b. Si se cancela la OC, devolver las líneas de pedidos_detalle a PENDIENTE_COMPRA
  if (payload.nuevo_estado === 'Cancelada') {
    const { data: lineasOC } = await supabase
      .from('ordenes_compra_detalle')
      .select('referencia, fsm_numeros')
      .eq('orden_compra_id', payload.orden_compra_id)

    if (lineasOC?.length) {
      const lineasInput: LineaOCInput[] = lineasOC.map((l: any) => ({
        referencia:    l.referencia,
        descripcion:   null,
        cantidad:      0,
        costo_unitario: null,
        unidad_medida: null,
        moneda:        null,
        fsm_numeros:   l.fsm_numeros ?? [],
      }))
      await marcarLineasPedidoEnOC(lineasInput, 'PENDIENTE_COMPRA')
    }
    revalidatePath('/compras')
  }

  // 3. Registrar en historial
  const { error: errHist } = await supabase
    .from('ordenes_compra_historial')
    .insert({
      orden_compra_id: payload.orden_compra_id,
      estado_anterior: estadoAnterior,
      estado_nuevo: payload.nuevo_estado,
      usuario: 'sistema',
      motivo: payload.motivo ?? null,
    })
  if (errHist) throw new Error(`Error registrando historial: ${errHist.message}`)

  revalidatePath('/compras/ordenes')
  revalidatePath(`/compras/oc-detalle/${payload.orden_compra_id}`)
  revalidatePath(`/operaciones/ordenes-compra/${payload.orden_compra_id}`)
  revalidatePath('/operaciones/ordenes-compra')
}

/** Agrega una línea nueva a una OC existente. */
export async function agregarLineaOC(payload: {
  orden_compra_id: string
  referencia: string
  descripcion?: string | null
  cantidad_solicitada: number
  costo_unitario?: number | null
  moneda?: string
}): Promise<void> {
  if (!payload.orden_compra_id) throw new Error('ID de OC requerido')
  if (!payload.referencia?.trim()) throw new Error('Referencia requerida')
  if (!payload.cantidad_solicitada || payload.cantidad_solicitada <= 0) throw new Error('Cantidad debe ser mayor a 0')

  const subtotal = payload.costo_unitario
    ? payload.costo_unitario * payload.cantidad_solicitada
    : null

  const { error } = await supabase.from('ordenes_compra_detalle').insert({
    orden_compra_id:     payload.orden_compra_id,
    referencia:          payload.referencia.trim().toUpperCase(),
    descripcion:         payload.descripcion?.trim() || null,
    cantidad_solicitada: payload.cantidad_solicitada,
    cantidad_recibida:   0,
    costo_unitario:      payload.costo_unitario ?? null,
    moneda:              payload.moneda ?? 'EUR',
    subtotal,
    estado_linea_oc:     'Pendiente',
    fsm_numeros:         [],
  })
  if (error) throw new Error(error.message)

  revalidatePath('/compras/ordenes')
  revalidatePath(`/operaciones/ordenes-compra/${payload.orden_compra_id}`)
}

/** Marca todas las líneas como Completadas y la OC como Recibida (entrega 100%). */
export async function recibirOCCompleta(orden_compra_id: string): Promise<void> {
  if (!orden_compra_id) throw new Error('ID de OC requerido')

  const { data: lineas, error: errLineas } = await supabase
    .from('ordenes_compra_detalle')
    .select('id, cantidad_solicitada')
    .eq('orden_compra_id', orden_compra_id)
  if (errLineas) throw new Error(errLineas.message)
  if (!lineas?.length) throw new Error('La OC no tiene líneas')

  for (const linea of lineas) {
    await supabase.from('ordenes_compra_detalle').update({
      cantidad_recibida: linea.cantidad_solicitada,
      estado_linea_oc:   'Completada',
    }).eq('id', linea.id)
  }

  const { data: oc } = await supabase
    .from('ordenes_compra')
    .select('estado')
    .eq('id', orden_compra_id)
    .single()

  await supabase.from('ordenes_compra').update({ estado: 'Recibida' }).eq('id', orden_compra_id)

  await supabase.from('ordenes_compra_historial').insert({
    orden_compra_id,
    estado_anterior: oc?.estado ?? null,
    estado_nuevo:    'Recibida',
    usuario:         'sistema',
    motivo:          'Recepción completa registrada manualmente',
  })

  revalidatePath('/compras/ordenes')
  revalidatePath(`/operaciones/ordenes-compra/${orden_compra_id}`)
  revalidatePath('/operaciones/ordenes-compra')
}

/**
 * Actualiza datos de cabecera de OC y/o líneas individuales.
 * Permite editar en cualquier estado.
 */
export async function actualizarOC(payload: {
  orden_compra_id: string
  proveedor?: string
  total_estimado?: number
  fecha_estimada_entrega?: string | null
  observaciones?: string | null
  numero_oc_proveedor?: string | null
  confirmacion_proveedor_url?: string | null
  lineas?: Array<{
    linea_id: string
    cantidad_solicitada?: number
    costo_unitario?: number
  }>
}): Promise<void> {
  if (!payload.orden_compra_id) throw new Error('ID de OC requerido')

  // 1. Actualizar cabecera si hay datos
  const actualizacionCabecera: Record<string, any> = {}
  if (payload.proveedor !== undefined) actualizacionCabecera.proveedor = payload.proveedor.trim()
  if (payload.total_estimado !== undefined) actualizacionCabecera.total_estimado = payload.total_estimado
  if (payload.fecha_estimada_entrega !== undefined) actualizacionCabecera.fecha_estimada_entrega = payload.fecha_estimada_entrega
  if (payload.observaciones !== undefined) actualizacionCabecera.observaciones = payload.observaciones
  if (payload.numero_oc_proveedor !== undefined) actualizacionCabecera.numero_oc_proveedor = payload.numero_oc_proveedor
  if (payload.confirmacion_proveedor_url !== undefined) actualizacionCabecera.confirmacion_proveedor_url = payload.confirmacion_proveedor_url

  if (Object.keys(actualizacionCabecera).length > 0) {
    const { error } = await supabase
      .from('ordenes_compra')
      .update(actualizacionCabecera)
      .eq('id', payload.orden_compra_id)
    if (error) throw new Error(error.message)
  }

  // 2. Actualizar líneas si hay
  if (payload.lineas && payload.lineas.length > 0) {
    for (const l of payload.lineas) {
      const actualizacionLinea: Record<string, any> = {}
      if (l.cantidad_solicitada !== undefined) actualizacionLinea.cantidad_solicitada = l.cantidad_solicitada
      if (l.costo_unitario !== undefined) actualizacionLinea.costo_unitario = l.costo_unitario

      if (Object.keys(actualizacionLinea).length > 0) {
        // Recalcular subtotal si se actualizó cantidad o costo
        if (actualizacionLinea.costo_unitario !== undefined || actualizacionLinea.cantidad_solicitada !== undefined) {
          const { data: lineaActual } = await supabase
            .from('ordenes_compra_detalle')
            .select('cantidad_solicitada, costo_unitario')
            .eq('id', l.linea_id)
            .single()

          const cant = actualizacionLinea.cantidad_solicitada ?? lineaActual?.cantidad_solicitada ?? 0
          const costo = actualizacionLinea.costo_unitario ?? lineaActual?.costo_unitario ?? null
          if (costo) actualizacionLinea.subtotal = cant * costo
        }

        const { error } = await supabase
          .from('ordenes_compra_detalle')
          .update(actualizacionLinea)
          .eq('id', l.linea_id)
        if (error) throw new Error(`Error actualizando línea: ${error.message}`)
      }
    }
  }

  revalidatePath('/compras/ordenes')
  revalidatePath(`/compras/oc-detalle/${payload.orden_compra_id}`)
}

// ── ORDENES DE COMPRA — Cambio de fecha Est. Entrega FSM con historial ───────

export async function actualizarFechaEtaOC(payload: {
  orden_compra_id: string
  fecha_nueva:     string
  motivo:          string
  usuario?:        string
}): Promise<void> {
  const { orden_compra_id, fecha_nueva, motivo, usuario } = payload
  if (!orden_compra_id || !fecha_nueva) throw new Error('orden_compra_id y fecha_nueva son requeridos')
  if (!motivo?.trim())                  throw new Error('El motivo del cambio es requerido')

  // Leer fecha anterior + numero_oc para el historial
  const { data: oc } = await supabase
    .from('ordenes_compra')
    .select('fecha_estimada_entrega, numero_oc')
    .eq('id', orden_compra_id)
    .single()

  // Actualizar fecha en la OC
  const { error } = await supabase
    .from('ordenes_compra')
    .update({ fecha_estimada_entrega: fecha_nueva })
    .eq('id', orden_compra_id)

  if (error) throw new Error(error.message)

  // Registrar cambio en historial
  await supabase.from('ordenes_compra_cambios_eta').insert({
    orden_compra_id,
    numero_oc:      oc?.numero_oc ?? '',
    fecha_anterior: oc?.fecha_estimada_entrega ?? null,
    fecha_nueva,
    motivo:  motivo.trim(),
    usuario: usuario?.trim() || 'sistema',
  })

  revalidatePath(`/operaciones/ordenes-compra/${orden_compra_id}`)
  revalidatePath('/operaciones/ordenes-compra')
}

// ── PEDIDOS FSM — Cambio de fecha de entrega con historial ─────────────────

export async function actualizarFechaEntregaPedido(payload: {
  pedido_id:  string
  fecha_nueva: string
  motivo?:    string
  usuario?:   string
}): Promise<void> {
  const { pedido_id, fecha_nueva, motivo, usuario } = payload
  if (!pedido_id || !fecha_nueva) throw new Error('pedido_id y fecha_nueva son requeridos')

  // Leer fecha anterior para el historial
  const { data: pedido } = await supabase
    .from('pedidos')
    .select('fecha_planeada_entrega')
    .eq('id', pedido_id)
    .single()

  // Actualizar fecha en pedido
  const { error } = await supabase
    .from('pedidos')
    .update({ fecha_planeada_entrega: fecha_nueva })
    .eq('id', pedido_id)

  if (error) throw new Error(error.message)

  // Registrar en historial de cambios de fecha
  await supabase.from('pedidos_cambios_fecha').insert({
    pedido_id,
    fecha_anterior: pedido?.fecha_planeada_entrega ?? null,
    fecha_nueva,
    motivo:  motivo?.trim()  || null,
    usuario: usuario?.trim() || 'sistema',
  })

  revalidatePath(`/ventas/pedidos/${pedido_id}`)
  revalidatePath('/ventas')
}

// ══════════════════════════════════════════════════════════════════════════════
// FASE 4 — DESPACHO Y ENTREGA
// ══════════════════════════════════════════════════════════════════════════════

export interface LineaDespachoInput {
  pedido_detalle_id: string
  referencia:        string
  descripcion:       string | null
  cantidad:          number
  ubicacion_origen:  string | null
}

/**
 * Crea un nuevo despacho en estado 'Preparando' con las líneas seleccionadas.
 * No descuenta inventario aún; eso ocurre en confirmarDespacho.
 */
export async function crearDespacho(payload: {
  pedido_id:      string
  lineas:         LineaDespachoInput[]
  tipo_despacho?: 'Interno' | 'Externo'
  observaciones?: string
}): Promise<{ id: string; numero_despacho: string }> {
  if (!payload.pedido_id)   throw new Error('FSM requerida')
  if (!payload.lineas?.length) throw new Error('Selecciona al menos una línea')

  const numero_despacho = genId('DES')

  // 1. Insertar cabecera
  const { data: despacho, error: errDes } = await supabase
    .from('despachos')
    .insert({
      numero_despacho,
      pedido_id:     payload.pedido_id,
      estado:        'Preparando',
      tipo_despacho: payload.tipo_despacho ?? 'Externo',
      observaciones: payload.observaciones?.trim() || null,
    })
    .select('id, numero_despacho')
    .single()
  if (errDes || !despacho) throw new Error(errDes?.message ?? 'Error creando despacho')

  // 2. Insertar líneas
  const lineasInsert = payload.lineas.map(l => ({
    despacho_id:         despacho.id,
    pedido_detalle_id:   l.pedido_detalle_id,
    referencia:          l.referencia,
    descripcion:         l.descripcion,
    cantidad_despachada: l.cantidad,
    ubicacion_origen:    l.ubicacion_origen,
  }))
  const { error: errLineas } = await supabase.from('despachos_detalle').insert(lineasInsert)
  if (errLineas) throw new Error(errLineas.message)

  revalidatePath('/ventas/despachos')
  revalidatePath(`/ventas/pedidos/${payload.pedido_id}`)
  return { id: despacho.id, numero_despacho: despacho.numero_despacho }
}

/**
 * Confirma el despacho: crea movimientos SALIDA, libera reservas,
 * actualiza estado_linea → DESPACHADO y, si todas las líneas están
 * despachadas, cambia el FSM a 'Entregada'.
 */
export async function confirmarDespacho(despachoId: string): Promise<void> {
  if (!despachoId) throw new Error('ID de despacho requerido')

  // 1. Obtener despacho + líneas
  const { data: despacho, error: errDes } = await supabase
    .from('despachos')
    .select('*, despachos_detalle(*)')
    .eq('id', despachoId)
    .single()
  if (errDes || !despacho) throw new Error('Despacho no encontrado')
  if (despacho.estado !== 'Preparando') throw new Error('El despacho ya fue confirmado')

  const hoy = new Date().toISOString().slice(0, 10)

  // 2. Por cada línea: crear movimiento SALIDA + liberar reserva + actualizar estado_linea
  for (const linea of (despacho.despachos_detalle as any[])) {
    // a) Movimiento SALIDA
    await supabase.from('movimientos').insert({
      id_evento:        genId('MOV'),
      fecha:            hoy,
      tipo_movimiento:  'SALIDA',
      referencia:       linea.referencia,
      cantidad:         linea.cantidad_despachada,
      ubicacion_origen: linea.ubicacion_origen,
      context:          `Despacho ${despacho.numero_despacho}`,
      usuario:          'sistema',
    })

    // b) Liberar reserva ACTIVA del pedido para esta referencia
    await supabase
      .from('reservas')
      .update({ estado: 'LIBERADA' })
      .eq('pedido_id', despacho.pedido_id)
      .eq('producto',  linea.referencia)
      .eq('estado',    'ACTIVA')

    // c) Actualizar estado_linea en pedidos_detalle
    if (linea.pedido_detalle_id) {
      await supabase
        .from('pedidos_detalle')
        .update({ estado_linea: 'DESPACHADO' })
        .eq('id', linea.pedido_detalle_id)
    }
  }

  // 3. Actualizar cabecera del despacho
  await supabase
    .from('despachos')
    .update({
      estado:          'Despachado',
      fecha_despacho:  new Date().toISOString(),
      confirmado_por:  'sistema',
    })
    .eq('id', despachoId)

  // 4. Verificar si TODAS las líneas del FSM están despachadas → 'Entregada'
  const { data: todasLineas } = await supabase
    .from('pedidos_detalle')
    .select('estado_linea')
    .eq('pedido_id', despacho.pedido_id)

  const todasDespachadas = (todasLineas ?? []).length > 0 &&
    (todasLineas ?? []).every((l: any) => l.estado_linea === 'DESPACHADO')

  if (todasDespachadas) {
    await supabase
      .from('pedidos')
      .update({ estado: 'Entregada' })
      .eq('id', despacho.pedido_id)
  }

  revalidatePath('/ventas/despachos')
  revalidatePath(`/ventas/despachos/${despachoId}`)
  revalidatePath(`/ventas/pedidos/${despacho.pedido_id}`)
  revalidatePath('/ventas')
  revalidatePath('/movimientos')
  revalidatePath('/reservas')
}

/**
 * Registra la confirmación de entrega en obra.
 * Actualiza el despacho a estado 'Entregado'.
 */
export async function registrarEntregaObra(payload: {
  despacho_id:          string
  fecha_entrega_real:   string
  recibido_por:         string
  observaciones_entrega?: string
}): Promise<void> {
  if (!payload.despacho_id)       throw new Error('ID de despacho requerido')
  if (!payload.fecha_entrega_real) throw new Error('Fecha de entrega requerida')
  if (!payload.recibido_por?.trim()) throw new Error('Persona que recibió es requerida')

  const { error } = await supabase
    .from('despachos')
    .update({
      estado:                'Entregado',
      fecha_entrega_real:    payload.fecha_entrega_real,
      recibido_por:          payload.recibido_por.trim(),
      observaciones_entrega: payload.observaciones_entrega?.trim() || null,
    })
    .eq('id', payload.despacho_id)
  if (error) throw new Error(error.message)

  revalidatePath('/ventas/despachos')
  revalidatePath(`/ventas/despachos/${payload.despacho_id}`)
}

/**
 * Guarda o actualiza los datos de transporte de un despacho.
 */
export async function actualizarTransporteDespacho(payload: {
  despacho_id:  string
  transportador?: string
  vehiculo?:      string
  numero_guia?:   string
}): Promise<void> {
  if (!payload.despacho_id) throw new Error('ID de despacho requerido')

  const { error } = await supabase
    .from('despachos')
    .update({
      transportador: payload.transportador?.trim() || null,
      vehiculo:      payload.vehiculo?.trim()      || null,
      numero_guia:   payload.numero_guia?.trim()   || null,
    })
    .eq('id', payload.despacho_id)
  if (error) throw new Error(error.message)

  revalidatePath(`/ventas/despachos/${payload.despacho_id}`)
  revalidatePath('/ventas/despachos')
}

// ── DEVOLUCIONES ───────────────────────────────────────────────────────────

/**
 * Registra una devolución de mercancía de un despacho entregado.
 * Crea movimientos de ENTRADA para restituir el inventario.
 */
export async function crearDevolucion(payload: {
  despacho_id:   string
  pedido_id:     string
  motivo:        string
  lineas: Array<{
    referencia:       string
    descripcion?:     string
    cantidad_devuelta: number
    estado_producto:  string
    motivo_linea?:    string
  }>
  observaciones?: string
}): Promise<{ id: string; numero_devolucion: string }> {
  if (!payload.despacho_id)     throw new Error('ID de despacho requerido')
  if (!payload.pedido_id)       throw new Error('ID de FSM requerido')
  if (!payload.motivo?.trim())  throw new Error('El motivo es obligatorio')
  if (!payload.lineas?.length)  throw new Error('Selecciona al menos una línea a devolver')

  const numero_devolucion = genId('DEV')
  const hoy = new Date().toISOString().slice(0, 10)

  // 1. Insertar cabecera
  const { data: dev, error: errDev } = await supabase
    .from('devoluciones')
    .insert({
      numero_devolucion,
      despacho_id:   payload.despacho_id,
      pedido_id:     payload.pedido_id,
      estado:        'Pendiente',
      motivo:        payload.motivo.trim(),
      fecha_devolucion: hoy,
      observaciones: payload.observaciones?.trim() || null,
    })
    .select('id, numero_devolucion')
    .single()
  if (errDev || !dev) throw new Error(errDev?.message ?? 'Error creando devolución')

  // 2. Insertar líneas
  const lineasInsert = payload.lineas.map(l => ({
    devolucion_id:    dev.id,
    referencia:       l.referencia,
    descripcion:      l.descripcion ?? null,
    cantidad_devuelta: l.cantidad_devuelta,
    estado_producto:  l.estado_producto,
    motivo_linea:     l.motivo_linea?.trim() || null,
  }))
  const { error: errLineas } = await supabase.from('devoluciones_detalle').insert(lineasInsert)
  if (errLineas) throw new Error(errLineas.message)

  // 3. Crear movimientos ENTRADA por cada línea devuelta
  const ahora = new Date().toISOString()   // fecha + hora completa
  for (const l of payload.lineas) {
    await supabase.from('movimientos').insert({
      id_evento:         genId('MOV'),
      fecha:             ahora,
      tipo_movimiento:   'ENTRADA',
      referencia:        l.referencia,
      cantidad:          l.cantidad_devuelta,
      context:           `Devolución ${numero_devolucion}`,
      usuario:           'sistema',
    })
  }

  revalidatePath('/ventas/devoluciones')
  revalidatePath(`/ventas/despachos/${payload.despacho_id}`)
  revalidatePath('/inventario')
  revalidatePath('/movimientos')

  return { id: dev.id, numero_devolucion: dev.numero_devolucion }
}

/**
 * Cambia el estado de una devolución (Pendiente → Recibida | Cancelada).
 * Al pasar a Recibida se registra quién recibió y la fecha real.
 */
export async function actualizarEstadoDevolucion(payload: {
  devolucion_id:        string
  nuevo_estado:         'Recibida' | 'Cancelada'
  recibido_por?:        string
  fecha_recepcion_real?: string
  observaciones?:       string
}): Promise<void> {
  if (!payload.devolucion_id)  throw new Error('ID de devolución requerido')
  if (!payload.nuevo_estado)   throw new Error('Estado requerido')

  const update: Record<string, unknown> = { estado: payload.nuevo_estado }
  if (payload.nuevo_estado === 'Recibida') {
    if (!payload.recibido_por?.trim()) throw new Error('Quien recibe es requerido')
    update.recibido_por        = payload.recibido_por.trim()
    update.fecha_recepcion_real = payload.fecha_recepcion_real || new Date().toISOString().slice(0, 10)
    if (payload.observaciones) update.observaciones = payload.observaciones.trim()
  }

  const { error } = await supabase
    .from('devoluciones')
    .update(update)
    .eq('id', payload.devolucion_id)
  if (error) throw new Error(error.message)

  revalidatePath('/ventas/devoluciones')
  revalidatePath(`/ventas/devoluciones/${payload.devolucion_id}`)
}

// ── EVIDENCIAS FOTOGRÁFICAS ────────────────────────────────────────────────

/**
 * Registra en BD la evidencia fotográfica ya subida a Supabase Storage.
 * El upload al bucket lo hace el componente cliente directamente.
 */
export async function registrarEvidencia(payload: {
  despacho_id:  string
  storage_path: string
  url:          string
  nombre:       string
  descripcion?: string
  tipo?:        'despacho' | 'entrega'
}): Promise<{ id: string }> {
  if (!payload.despacho_id)  throw new Error('Despacho requerido')
  if (!payload.url)          throw new Error('URL de imagen requerida')

  const { data, error } = await supabase
    .from('despachos_evidencias')
    .insert({
      despacho_id:  payload.despacho_id,
      storage_path: payload.storage_path,
      url:          payload.url,
      nombre:       payload.nombre,
      descripcion:  payload.descripcion?.trim() || null,
      tipo:         payload.tipo ?? 'entrega',
      subido_por:   'sistema',
    })
    .select('id')
    .single()

  if (error || !data) throw new Error(error?.message ?? 'Error registrando evidencia')

  revalidatePath(`/ventas/despachos/${payload.despacho_id}`)
  return { id: data.id }
}

/**
 * Elimina una evidencia de la BD. El borrado del Storage lo hace el cliente.
 */
export async function eliminarEvidencia(payload: {
  evidencia_id: string
  despacho_id:  string
}): Promise<void> {
  if (!payload.evidencia_id) throw new Error('ID de evidencia requerido')

  const { error } = await supabase
    .from('despachos_evidencias')
    .delete()
    .eq('id', payload.evidencia_id)

  if (error) throw new Error(error.message)

  revalidatePath(`/ventas/despachos/${payload.despacho_id}`)
}

// ── TRASPASOS ENTRE BODEGAS ────────────────────────────────────────────────

/**
 * Crear un traspaso en estado Borrador.
 */
export async function crearTraspaso(payload: {
  referencia:        string
  descripcion?:      string
  cantidad:          number
  ubicacion_origen:  string
  ubicacion_destino: string
  motivo?:           string
  solicitado_por?:   string
  observaciones?:    string
}): Promise<{ id: string; numero_traspaso: string }> {
  if (!payload.referencia)        throw new Error('Referencia requerida')
  if (!payload.cantidad || payload.cantidad <= 0) throw new Error('Cantidad inválida')
  if (!payload.ubicacion_origen)  throw new Error('Ubicación origen requerida')
  if (!payload.ubicacion_destino) throw new Error('Ubicación destino requerida')
  if (payload.ubicacion_origen === payload.ubicacion_destino) throw new Error('Origen y destino no pueden ser iguales')

  const numero = genId('TRP')

  const { data, error } = await supabase
    .from('traspasos')
    .insert({
      numero_traspaso:   numero,
      estado:            'Borrador',
      referencia:        payload.referencia,
      descripcion:       payload.descripcion  ?? null,
      cantidad:          payload.cantidad,
      ubicacion_origen:  payload.ubicacion_origen,
      ubicacion_destino: payload.ubicacion_destino,
      motivo:            payload.motivo        ?? null,
      solicitado_por:    payload.solicitado_por ?? 'sistema',
      observaciones:     payload.observaciones ?? null,
    })
    .select('id, numero_traspaso')
    .single()

  if (error) throw new Error(error.message)

  revalidatePath('/inventario/traspasos')
  return { id: data.id, numero_traspaso: data.numero_traspaso }
}

/**
 * Aprobar un traspaso: Borrador → Aprobado
 */
export async function aprobarTraspaso(payload: {
  traspaso_id: string
  aprobado_por?: string
}): Promise<void> {
  const { error } = await supabase
    .from('traspasos')
    .update({
      estado:           'Aprobado',
      aprobado_por:     payload.aprobado_por ?? 'sistema',
      fecha_aprobacion: new Date().toISOString(),
    })
    .eq('id', payload.traspaso_id)
    .eq('estado', 'Borrador')

  if (error) throw new Error(error.message)

  revalidatePath('/inventario/traspasos')
  revalidatePath(`/inventario/traspasos/${payload.traspaso_id}`)
}

/**
 * Confirmar salida: Aprobado → En Tránsito
 * Registra movimiento SALIDA del origen.
 */
export async function confirmarSalidaTraspaso(payload: {
  traspaso_id:   string
  despachado_por?: string
  observaciones?:  string
}): Promise<void> {
  // Leer datos del traspaso
  const { data: trp, error: errTrp } = await supabase
    .from('traspasos')
    .select('*')
    .eq('id', payload.traspaso_id)
    .eq('estado', 'Aprobado')
    .single()

  if (errTrp || !trp) throw new Error('Traspaso no encontrado o no está en estado Aprobado')

  // Registrar SALIDA en movimientos
  const { error: errMov } = await supabase.from('movimientos').insert({
    id_evento:        genId('MOV'),
    fecha:            new Date().toISOString(),
    tipo_movimiento:  'SALIDA',
    referencia:       trp.referencia,
    cantidad:         trp.cantidad,
    ubicacion_origen: trp.ubicacion_origen,
    context:          `Traspaso ${trp.numero_traspaso} → ${trp.ubicacion_destino}`,
    usuario:          payload.despachado_por ?? 'sistema',
  })
  if (errMov) throw new Error(errMov.message)

  // Actualizar estado
  const { error } = await supabase
    .from('traspasos')
    .update({
      estado:          'En Tránsito',
      despachado_por:  payload.despachado_por ?? 'sistema',
      fecha_despacho:  new Date().toISOString(),
      observaciones:   payload.observaciones ?? null,
    })
    .eq('id', payload.traspaso_id)

  if (error) throw new Error(error.message)

  revalidatePath('/inventario/traspasos')
  revalidatePath(`/inventario/traspasos/${payload.traspaso_id}`)
  revalidatePath('/movimientos')
  revalidatePath('/inventario')
}

/**
 * Confirmar recepción: En Tránsito → Recibido
 * Registra movimiento ENTRADA al destino.
 */
export async function confirmarRecepcionTraspaso(payload: {
  traspaso_id:    string
  recibido_por?:  string
  observaciones?: string
}): Promise<void> {
  const { data: trp, error: errTrp } = await supabase
    .from('traspasos')
    .select('*')
    .eq('id', payload.traspaso_id)
    .eq('estado', 'En Tránsito')
    .single()

  if (errTrp || !trp) throw new Error('Traspaso no encontrado o no está en estado En Tránsito')

  // Registrar ENTRADA en destino
  const { error: errMov } = await supabase.from('movimientos').insert({
    id_evento:         genId('MOV'),
    fecha:             new Date().toISOString(),
    tipo_movimiento:   'TRASLADO',
    referencia:        trp.referencia,
    cantidad:          trp.cantidad,
    ubicacion_origen:  trp.ubicacion_origen,
    ubicacion_destino: trp.ubicacion_destino,
    context:           `Recepción traspaso ${trp.numero_traspaso}`,
    usuario:           payload.recibido_por ?? 'sistema',
  })
  if (errMov) throw new Error(errMov.message)

  // Actualizar estado
  const { error } = await supabase
    .from('traspasos')
    .update({
      estado:           'Recibido',
      recibido_por:     payload.recibido_por ?? 'sistema',
      fecha_recepcion:  new Date().toISOString(),
      observaciones:    payload.observaciones
        ? (trp.observaciones ? `${trp.observaciones} | ${payload.observaciones}` : payload.observaciones)
        : trp.observaciones,
    })
    .eq('id', payload.traspaso_id)

  if (error) throw new Error(error.message)

  revalidatePath('/inventario/traspasos')
  revalidatePath(`/inventario/traspasos/${payload.traspaso_id}`)
  revalidatePath('/movimientos')
  revalidatePath('/inventario')
}

/**
 * Cancelar un traspaso (cualquier estado anterior a Recibido)
 */
export async function cancelarTraspaso(payload: {
  traspaso_id:    string
  motivo_cancel?: string
}): Promise<void> {
  const { error } = await supabase
    .from('traspasos')
    .update({
      estado:       'Cancelado',
      observaciones: payload.motivo_cancel ?? null,
    })
    .eq('id', payload.traspaso_id)
    .not('estado', 'in', '("Recibido","Cancelado")')

  if (error) throw new Error(error.message)

  revalidatePath('/inventario/traspasos')
  revalidatePath(`/inventario/traspasos/${payload.traspaso_id}`)
}

// ── AJUSTES DE INVENTARIO ──────────────────────────────────────────────────

/**
 * Crear un ajuste de inventario (queda en estado Pendiente de aprobación).
 */
export async function crearAjuste(payload: {
  referencia:     string
  descripcion?:   string
  cantidad:       number        // siempre positivo
  tipo:           'POSITIVO' | 'NEGATIVO'
  motivo:         string
  ubicacion?:     string
  costo_unitario?: number
  solicitado_por?: string
  observaciones?: string
}): Promise<{ id: string; numero_ajuste: string }> {
  if (!payload.referencia)  throw new Error('Referencia requerida')
  if (!payload.cantidad || payload.cantidad <= 0) throw new Error('Cantidad inválida')
  if (!payload.motivo)      throw new Error('Motivo requerido')

  const numero = genId('AJU')

  const { data, error } = await supabase
    .from('ajustes_inventario')
    .insert({
      numero_ajuste:  numero,
      estado:         'Pendiente',
      referencia:     payload.referencia,
      descripcion:    payload.descripcion    ?? null,
      cantidad:       payload.cantidad,
      tipo:           payload.tipo,
      motivo:         payload.motivo,
      ubicacion:      payload.ubicacion      ?? null,
      costo_unitario: payload.costo_unitario ?? null,
      solicitado_por: payload.solicitado_por ?? 'sistema',
      observaciones:  payload.observaciones  ?? null,
    })
    .select('id, numero_ajuste')
    .single()

  if (error) throw new Error(error.message)

  revalidatePath('/inventario/ajustes')
  return { id: data.id, numero_ajuste: data.numero_ajuste }
}

/**
 * Aprobar un ajuste: Pendiente → Aprobado.
 * Registra el movimiento de AJUSTE_POSITIVO o AJUSTE_NEGATIVO.
 * Actualiza costo_promedio si es positivo con costo cargado.
 */
export async function aprobarAjuste(payload: {
  ajuste_id:    string
  aprobado_por?: string
}): Promise<void> {
  const { data: ajuste, error: errRead } = await supabase
    .from('ajustes_inventario')
    .select('*')
    .eq('id', payload.ajuste_id)
    .eq('estado', 'Pendiente')
    .single()

  if (errRead || !ajuste) throw new Error('Ajuste no encontrado o no está pendiente')

  const tipoMov = ajuste.tipo === 'POSITIVO' ? 'AJUSTE_POSITIVO' : 'AJUSTE_NEGATIVO'

  // Registrar movimiento
  const { error: errMov } = await supabase.from('movimientos').insert({
    id_evento:        genId('MOV'),
    fecha:            new Date().toISOString(),
    tipo_movimiento:  tipoMov,
    referencia:       ajuste.referencia,
    cantidad:         ajuste.cantidad,
    ubicacion_origen: ajuste.tipo === 'NEGATIVO' ? (ajuste.ubicacion ?? null) : null,
    ubicacion_destino:ajuste.tipo === 'POSITIVO' ? (ajuste.ubicacion ?? null) : null,
    context:          `Ajuste ${ajuste.numero_ajuste} — ${ajuste.motivo}`,
    costo_unitario:   ajuste.costo_unitario ?? null,
    usuario:          payload.aprobado_por ?? 'sistema',
  })
  if (errMov) throw new Error(errMov.message)

  // Si es positivo con costo, actualizar costo_promedio
  if (ajuste.tipo === 'POSITIVO' && ajuste.costo_unitario) {
    const costoNuevo = Number(ajuste.costo_unitario)
    const { data: inv  } = await supabase.from('inventario_resumen').select('cantidad_total').eq('referencia', ajuste.referencia).maybeSingle()
    const { data: prod } = await supabase.from('productos').select('costo_promedio').eq('referencia', ajuste.referencia).maybeSingle()
    const stockActual   = Number(inv?.cantidad_total   ?? 0)
    const costoActual   = Number(prod?.costo_promedio  ?? costoNuevo)
    const stockAnterior = Math.max(0, stockActual - Number(ajuste.cantidad))
    const nuevoPromedio = stockAnterior === 0
      ? costoNuevo
      : (stockAnterior * costoActual + Number(ajuste.cantidad) * costoNuevo) / (stockAnterior + Number(ajuste.cantidad))
    await supabase.from('productos').update({ costo_promedio: Math.round(nuevoPromedio * 100) / 100 }).eq('referencia', ajuste.referencia)
  }

  // Actualizar estado del ajuste
  const { error } = await supabase
    .from('ajustes_inventario')
    .update({
      estado:           'Aprobado',
      aprobado_por:     payload.aprobado_por ?? 'sistema',
      fecha_aprobacion: new Date().toISOString(),
    })
    .eq('id', payload.ajuste_id)

  if (error) throw new Error(error.message)

  revalidatePath('/inventario/ajustes')
  revalidatePath('/inventario')
  revalidatePath('/movimientos')
}

/**
 * Cancelar un ajuste pendiente.
 */
export async function cancelarAjuste(payload: {
  ajuste_id:    string
  motivo?:      string
}): Promise<void> {
  const { error } = await supabase
    .from('ajustes_inventario')
    .update({
      estado:        'Cancelado',
      observaciones: payload.motivo ?? null,
    })
    .eq('id', payload.ajuste_id)
    .eq('estado', 'Pendiente')

  if (error) throw new Error(error.message)

  revalidatePath('/inventario/ajustes')
}

// ── LOTES ────────────────────────────────────────────────────────────────────

/**
 * Cambiar el estado de un lote (Activo / Agotado / Vencido / Cuarentena).
 */
export async function actualizarEstadoLote(payload: {
  lote_id: string
  estado:  'Activo' | 'Agotado' | 'Vencido' | 'Cuarentena'
}): Promise<void> {
  const { error } = await supabase
    .from('lotes')
    .update({ estado: payload.estado, updated_at: new Date().toISOString() })
    .eq('id', payload.lote_id)

  if (error) throw new Error(error.message)

  revalidatePath('/inventario/lotes')
}

/**
 * Crear un nuevo lote manualmente.
 */
export async function crearLote(payload: {
  referencia:        string
  numero_lote:       string
  descripcion?:      string
  fecha_ingreso:     string
  fecha_vencimiento?: string
  cantidad_inicial:  number
  ubicacion?:        string
  orden_compra_id?:  string
  notas?:            string
}): Promise<void> {
  if (!payload.referencia?.trim())  throw new Error('La referencia es obligatoria')
  if (!payload.numero_lote?.trim()) throw new Error('El número de lote es obligatorio')
  if (payload.cantidad_inicial <= 0) throw new Error('La cantidad inicial debe ser mayor a 0')

  const { error } = await supabase.from('lotes').insert({
    referencia:        payload.referencia.trim(),
    numero_lote:       payload.numero_lote.trim(),
    descripcion:       payload.descripcion?.trim() ?? null,
    fecha_ingreso:     payload.fecha_ingreso,
    fecha_vencimiento: payload.fecha_vencimiento ?? null,
    cantidad_inicial:  payload.cantidad_inicial,
    cantidad_actual:   payload.cantidad_inicial,
    ubicacion:         payload.ubicacion?.trim() ?? null,
    orden_compra_id:   payload.orden_compra_id ?? null,
    notas:             payload.notas?.trim() ?? null,
    estado:            'Activo',
  })

  if (error) {
    if (error.code === '23505') throw new Error(`El lote "${payload.numero_lote}" ya existe para esta referencia`)
    throw new Error(error.message)
  }

  revalidatePath('/inventario/lotes')
}

// ── SERIALES ─────────────────────────────────────────────────────────────────

/**
 * Cambiar el estado de un serial (Disponible / Despachado / Dañado / En Reparación / Baja).
 */
export async function actualizarEstadoSerial(payload: {
  serial_id: string
  estado:    'Disponible' | 'Despachado' | 'Dañado' | 'En Reparación' | 'Baja'
}): Promise<void> {
  const { error } = await supabase
    .from('seriales')
    .update({ estado: payload.estado, updated_at: new Date().toISOString() })
    .eq('id', payload.serial_id)

  if (error) throw new Error(error.message)

  revalidatePath('/inventario/seriales')
}

/**
 * Registrar un nuevo número de serie.
 */
export async function registrarSerial(payload: {
  referencia:       string
  numero_serie:     string
  descripcion?:     string
  fecha_ingreso:    string
  ubicacion?:       string
  orden_compra_id?: string
  notas?:           string
}): Promise<void> {
  if (!payload.referencia?.trim())   throw new Error('La referencia es obligatoria')
  if (!payload.numero_serie?.trim()) throw new Error('El número de serie es obligatorio')

  const { error } = await supabase.from('seriales').insert({
    referencia:       payload.referencia.trim(),
    numero_serie:     payload.numero_serie.trim(),
    descripcion:      payload.descripcion?.trim() ?? null,
    fecha_ingreso:    payload.fecha_ingreso,
    ubicacion:        payload.ubicacion?.trim() ?? null,
    orden_compra_id:  payload.orden_compra_id ?? null,
    notas:            payload.notas?.trim() ?? null,
    estado:           'Disponible',
  })

  if (error) {
    if (error.code === '23505') throw new Error(`El número de serie "${payload.numero_serie}" ya está registrado`)
    throw new Error(error.message)
  }

  revalidatePath('/inventario/seriales')
}

// ── CONTEOS CÍCLICOS (5.12 / 5.13 / 5.14) ───────────────────────────────────

/**
 * Crea un conteo programado.
 * Devuelve el UUID del conteo creado para redirigir a su detalle.
 * Las líneas (snapshot) se crean al INICIAR el conteo, no al programarlo.
 */
export async function crearConteo(payload: {
  nombre:            string | null
  ciclo:             string
  clasificacion_abc: 'A' | 'B' | 'C' | 'Todos'
  fecha_programada:  string
  observaciones:     string | null
}): Promise<string> {
  const fecha   = new Date().toISOString().slice(0, 10).replace(/-/g, '')
  const rand    = Math.random().toString(36).substr(2, 4).toUpperCase()
  const numero  = `CONT-${fecha}-${rand}`

  const { data, error } = await supabase
    .from('conteos_inventario')
    .insert({
      numero_conteo:     numero,
      nombre:            payload.nombre,
      ciclo:             payload.ciclo,
      clasificacion_abc: payload.clasificacion_abc,
      fecha_programada:  payload.fecha_programada,
      observaciones:     payload.observaciones,
      estado:            'Programado',
    })
    .select('id')
    .single()

  if (error) throw new Error(error.message)
  revalidatePath('/inventario/conteos')
  return data.id
}

/**
 * Inicia un conteo: genera el snapshot de inventario y cambia estado a 'En Curso'.
 * La clasificación ABC se calcula en tiempo real por valor (stock × costo).
 */
export async function iniciarConteo(conteo_id: string): Promise<void> {
  // 1. Obtener datos del conteo
  const { data: conteo } = await supabase
    .from('conteos_inventario')
    .select('clasificacion_abc, ubicacion')
    .eq('id', conteo_id)
    .single()

  if (!conteo) throw new Error('Conteo no encontrado')

  // 2. Productos activos con costo
  const { data: prods } = await supabase
    .from('productos')
    .select('referencia, descripcion, costo_promedio_cop, costo_unitario')
    .eq('activo', true)

  // 3. Stock actual (snapshot)
  let invQuery = supabase.from('inventario_resumen').select('referencia, cantidad_disponible')
  if (conteo.ubicacion) {
    // Si el conteo es por ubicación, filtramos inventario_ubicaciones
    const { data: invUbic } = await supabase
      .from('inventario_ubicaciones')
      .select('referencia, cantidad')
      .eq('ubicacion', conteo.ubicacion)
      .gt('cantidad', 0)
    const stockMap: Record<string, number> = {}
    ;(invUbic ?? []).forEach((r: any) => { stockMap[r.referencia] = Number(r.cantidad) })

    // Filtrar productos que tienen stock en esa ubicación
    const prodMap: Record<string, string> = {}
    ;(prods ?? []).forEach((p: any) => { prodMap[p.referencia] = p.descripcion ?? '' })

    const lineas = Object.entries(stockMap)
      .filter(([ref]) => prodMap[ref] !== undefined)
      .map(([ref, qty]) => ({
        conteo_id,
        referencia:       ref,
        descripcion:      prodMap[ref] ?? null,
        ubicacion:        conteo.ubicacion,
        cantidad_sistema: qty,
        estado_linea:     'Pendiente',
      }))

    if (lineas.length > 0) {
      const { error: errLineas } = await supabase.from('conteos_detalle').insert(lineas)
      if (errLineas) throw new Error(errLineas.message)
    }

    const { error } = await supabase
      .from('conteos_inventario')
      .update({
        estado:            'En Curso',
        fecha_inicio:      new Date().toISOString(),
        total_referencias: lineas.length,
        updated_at:        new Date().toISOString(),
      })
      .eq('id', conteo_id)
    if (error) throw new Error(error.message)

    revalidatePath('/inventario/conteos')
    revalidatePath(`/inventario/conteos/${conteo_id}`)
    return
  }

  // 4. Snapshot: partir de referencias con stock real (independiente de activo=true)
  const { data: inv } = await supabase
    .from('inventario_resumen')
    .select('referencia, cantidad_disponible, cantidad_total')

  const stockMap: Record<string, number> = {}
  ;(inv ?? []).forEach((r: any) => {
    // Usar cantidad_total para el snapshot (incluye reservadas; refleja el stock físico)
    const qty = Number(r.cantidad_total ?? r.cantidad_disponible ?? 0)
    if (qty > 0) stockMap[r.referencia] = qty
  })

  if (Object.keys(stockMap).length === 0) {
    throw new Error('No hay referencias con stock en el inventario')
  }

  // 5. Enriquecer con descripción y costo (todos los productos, sin filtro activo)
  const refs = Object.keys(stockMap)
  const { data: prodsInfo } = await supabase
    .from('productos')
    .select('referencia, descripcion, costo_promedio_cop, costo_unitario')
    .in('referencia', refs)

  const prodInfoMap: Record<string, { descripcion: string | null; costo: number }> = {}
  ;(prodsInfo ?? []).forEach((p: any) => {
    prodInfoMap[p.referencia] = {
      descripcion: p.descripcion ?? null,
      costo:       Number(p.costo_promedio_cop ?? p.costo_unitario ?? 0),
    }
  })

  // 6. Clasificar ABC por valor
  type ProdRow = { referencia: string; descripcion: string | null; valor: number }
  const prodsConValor: ProdRow[] = refs
    .map(ref => ({
      referencia:  ref,
      descripcion: prodInfoMap[ref]?.descripcion ?? null,
      valor:       stockMap[ref] * (prodInfoMap[ref]?.costo ?? 0),
    }))
    .sort((a: ProdRow, b: ProdRow) => b.valor - a.valor)

  const totalValor = prodsConValor.reduce((s: number, p: ProdRow) => s + p.valor, 0)
  let acum = 0
  const clasificados = prodsConValor.map((p: ProdRow) => {
    acum += p.valor
    const pctAcum = totalValor > 0 ? (acum / totalValor) * 100 : 0
    // Si totalValor = 0 (todos costo=0), todos son clase A para no dejar conteo vacío
    const clase: 'A' | 'B' | 'C' = pctAcum <= 80 ? 'A' : pctAcum <= 95 ? 'B' : 'C'
    return { ...p, clase }
  })

  // 7. Filtrar por clase si corresponde
  const filtrados = conteo.clasificacion_abc === 'Todos'
    ? clasificados
    : clasificados.filter((p: any) => p.clase === conteo.clasificacion_abc)

  if (filtrados.length === 0) {
    const total = clasificados.length
    throw new Error(
      `Clase ${conteo.clasificacion_abc} no tiene referencias en este inventario. ` +
      `Hay ${total} ref. en total — prueba con "Todos" o cambia la clase.`
    )
  }

  const lineas = filtrados.map((p: any) => ({
    conteo_id,
    referencia:       p.referencia,
    descripcion:      p.descripcion,
    ubicacion:        null,
    cantidad_sistema: stockMap[p.referencia] ?? 0,
    estado_linea:     'Pendiente',
  }))

  const { error: errLineas } = await supabase.from('conteos_detalle').insert(lineas)
  if (errLineas) throw new Error(errLineas.message)

  // 8. Actualizar cabecera
  const { error } = await supabase
    .from('conteos_inventario')
    .update({
      estado:            'En Curso',
      fecha_inicio:      new Date().toISOString(),
      total_referencias: lineas.length,
      updated_at:        new Date().toISOString(),
    })
    .eq('id', conteo_id)
  if (error) throw new Error(error.message)

  revalidatePath('/inventario/conteos')
  revalidatePath(`/inventario/conteos/${conteo_id}`)
}

/**
 * Registra la cantidad contada para una línea del conteo.
 * Si todas las líneas del conteo están contadas, cambia el estado a 'Contado'.
 */
export async function registrarCantidadContada(payload: {
  detalle_id:       string
  cantidad_contada: number
  notas:            string | null
}): Promise<void> {
  // 1. Obtener línea para saber el conteo_id y cantidad_sistema
  const { data: linea } = await supabase
    .from('conteos_detalle')
    .select('conteo_id, cantidad_sistema')
    .eq('id', payload.detalle_id)
    .single()

  if (!linea) throw new Error('Línea no encontrada')

  const diferencia = payload.cantidad_contada - Number(linea.cantidad_sistema)

  // 2. Actualizar línea
  const { error } = await supabase
    .from('conteos_detalle')
    .update({
      cantidad_contada: payload.cantidad_contada,
      diferencia,
      estado_linea: 'Contado',
      notas:        payload.notas,
      fecha_conteo: new Date().toISOString(),
    })
    .eq('id', payload.detalle_id)

  if (error) throw new Error(error.message)

  // 3. Actualizar contador de contadas en la cabecera
  const { data: pendientes } = await supabase
    .from('conteos_detalle')
    .select('id')
    .eq('conteo_id', linea.conteo_id)
    .eq('estado_linea', 'Pendiente')

  const totalContadas = await supabase
    .from('conteos_detalle')
    .select('id', { count: 'exact', head: true })
    .eq('conteo_id', linea.conteo_id)
    .neq('estado_linea', 'Pendiente')

  const { error: errUpd } = await supabase
    .from('conteos_inventario')
    .update({
      total_contadas: totalContadas.count ?? 0,
      // Si no quedan pendientes, pasar a 'Contado'
      ...(pendientes?.length === 0 ? { estado: 'Contado', fecha_fin: new Date().toISOString() } : {}),
      updated_at: new Date().toISOString(),
    })
    .eq('id', linea.conteo_id)

  if (errUpd) throw new Error(errUpd.message)

  revalidatePath(`/inventario/conteos/${linea.conteo_id}`)
  revalidatePath('/inventario/conteos')
}

/**
 * Reconcilia las diferencias del conteo:
 * - Para cada línea con diferencia ≠ 0, crea un ajuste de inventario (Positivo o Negativo).
 * - Marca el conteo como 'Reconciliado'.
 */
export async function reconciliarConteo(payload: {
  conteo_id: string
  lineas_con_diferencia: Array<{
    detalle_id:       string
    referencia:       string
    diferencia:       number
    cantidad_sistema: number
  }>
}): Promise<void> {
  const fecha    = new Date().toISOString().slice(0, 10).replace(/-/g, '')
  const errores: string[] = []

  for (const linea of payload.lineas_con_diferencia) {
    if (linea.diferencia === 0) continue

    const rand        = Math.random().toString(36).substr(2, 4).toUpperCase()
    const numero      = `AJ-CONT-${fecha}-${rand}`
    const tipo        = linea.diferencia > 0 ? 'POSITIVO' : 'NEGATIVO'
    const cantidad    = Math.abs(linea.diferencia)

    // Crear ajuste de inventario
    const { error: errAjuste } = await supabase.from('ajustes_inventario').insert({
      numero_ajuste:  numero,
      estado:         'Aprobado',
      referencia:     linea.referencia,
      cantidad,
      tipo,
      motivo:         'Conteo físico',
      observaciones:  `Conteo ${payload.conteo_id} — diferencia: ${linea.diferencia > 0 ? '+' : ''}${linea.diferencia}`,
      aprobado_por:   'sistema',
      fecha_aprobacion: new Date().toISOString(),
    })

    if (errAjuste) {
      errores.push(`${linea.referencia}: ${errAjuste.message}`)
      continue
    }

    // Registrar movimiento
    await supabase.from('movimientos').insert({
      id_evento:         `MOV-${fecha}-${rand}`,
      fecha:             new Date().toISOString().split('T')[0],
      tipo_movimiento:   tipo === 'POSITIVO' ? 'ENTRADA' : 'SALIDA',
      referencia:        linea.referencia,
      cantidad,
      context:           `Ajuste conteo ${payload.conteo_id}`,
      usuario:           'sistema',
    })

    // Marcar línea como ajustada
    await supabase
      .from('conteos_detalle')
      .update({ estado_linea: 'Ajustado', ajuste_generado: true })
      .eq('id', linea.detalle_id)
  }

  if (errores.length > 0) throw new Error(`Errores en ${errores.length} línea(s): ${errores[0]}`)

  // Marcar conteo como reconciliado
  const { error } = await supabase
    .from('conteos_inventario')
    .update({
      estado:     'Reconciliado',
      updated_at: new Date().toISOString(),
    })
    .eq('id', payload.conteo_id)

  if (error) throw new Error(error.message)

  revalidatePath(`/inventario/conteos/${payload.conteo_id}`)
  revalidatePath('/inventario/conteos')
  revalidatePath('/inventario/ajustes')
  revalidatePath('/inventario')
}

/**
 * Cancela un conteo (solo desde estado Programado o En Curso).
 */
export async function cancelarConteo(conteo_id: string): Promise<void> {
  const { error } = await supabase
    .from('conteos_inventario')
    .update({ estado: 'Cancelado', updated_at: new Date().toISOString() })
    .eq('id', conteo_id)
    .in('estado', ['Programado', 'En Curso'])

  if (error) throw new Error(error.message)

  revalidatePath('/inventario/conteos')
  revalidatePath(`/inventario/conteos/${conteo_id}`)
}

// ── INVENTARIO ANUAL (5.17) ───────────────────────────────────────────────────

/**
 * Crea un conteo anual, carga todas las referencias con stock y
 * opcionalmente congela el inventario.
 */
export async function iniciarInventarioAnual(payload: {
  fecha: string
  congelar: boolean
}): Promise<{ conteo_id: string }> {
  const now   = new Date()
  const mes   = String(now.getMonth() + 1).padStart(2, '0')
  const rand  = Math.random().toString(36).substr(2, 4).toUpperCase()
  const numero = `CI-ANUAL-${now.getFullYear()}-${mes}-${rand}`

  // Cargar todas las referencias con stock desde inventario_resumen
  const { data: invData } = await supabase
    .from('inventario_resumen')
    .select('referencia, cantidad_total')
    .gt('cantidad_total', 0)
  const refs = invData ?? []

  // Crear encabezado del conteo
  const { data: conteo, error: errConteo } = await supabase
    .from('conteos_inventario')
    .insert({
      numero_conteo:       numero,
      ciclo:               'Anual',
      clasificacion_abc:   'Todos',
      estado:              'En Curso',
      fecha_programada:    payload.fecha,
      total_referencias:   refs.length,
      es_inventario_anual: true,
      congelado_desde:     payload.congelar ? new Date().toISOString() : null,
    })
    .select('id')
    .single()

  if (errConteo || !conteo) throw new Error(errConteo?.message ?? 'Error creando conteo anual')

  // Insertar líneas en lotes de 100
  if (refs.length > 0) {
    const lineas = refs.map((r: any) => ({
      conteo_id:        conteo.id,
      referencia:       r.referencia,
      cantidad_sistema: Number(r.cantidad_total),
      estado_linea:     'Pendiente',
    }))
    for (let i = 0; i < lineas.length; i += 100) {
      const { error: errL } = await supabase
        .from('conteos_detalle')
        .insert(lineas.slice(i, i + 100))
      if (errL) throw new Error(errL.message)
    }
  }

  // Actualizar parámetros del sistema
  await supabase
    .from('parametros_sistema')
    .update({ valor: conteo.id, updated_at: new Date().toISOString() })
    .eq('clave', 'inventario_anual_conteo_id')

  if (payload.congelar) {
    await supabase
      .from('parametros_sistema')
      .update({ valor: 'true', updated_at: new Date().toISOString() })
      .eq('clave', 'inventario_congelado')
  }

  revalidatePath('/inventario/inventario-anual')
  revalidatePath('/inventario/conteos')
  return { conteo_id: conteo.id }
}

/** Congela el inventario (bloquea movimientos). */
export async function congelarInventario(): Promise<void> {
  const { error } = await supabase
    .from('parametros_sistema')
    .update({ valor: 'true', updated_at: new Date().toISOString() })
    .eq('clave', 'inventario_congelado')
  if (error) throw new Error(error.message)
  revalidatePath('/inventario/inventario-anual')
}

/** Descongela el inventario y limpia el conteo anual activo. */
export async function descongelarInventario(): Promise<void> {
  const { error: e1 } = await supabase
    .from('parametros_sistema')
    .update({ valor: 'false', updated_at: new Date().toISOString() })
    .eq('clave', 'inventario_congelado')
  if (e1) throw new Error(e1.message)

  await supabase
    .from('parametros_sistema')
    .update({ valor: '', updated_at: new Date().toISOString() })
    .eq('clave', 'inventario_anual_conteo_id')

  revalidatePath('/inventario/inventario-anual')
}

// ── CUARENTENA (5.19) ─────────────────────────────────────────────────────────

/**
 * Libera o destruye un lote en cuarentena.
 * - 'liberar' → estado = Activo
 * - 'destruir' → estado = Agotado + ajuste negativo + movimiento
 */
export async function liberarCuarentena(payload: {
  lote_id:  string
  accion:   'liberar' | 'destruir'
  motivo?:  string
}): Promise<void> {
  const nuevoEstado = payload.accion === 'liberar' ? 'Activo' : 'Agotado'

  const { data: lote, error: errLote } = await supabase
    .from('lotes')
    .update({ estado: nuevoEstado, updated_at: new Date().toISOString() })
    .eq('id', payload.lote_id)
    .select('referencia, cantidad_actual, numero_lote')
    .single()

  if (errLote || !lote) throw new Error(errLote?.message ?? 'Error actualizando lote')

  // Si se destruye y hay stock, generar ajuste negativo
  if (payload.accion === 'destruir' && Number(lote.cantidad_actual) > 0) {
    const fecha = new Date().toISOString().slice(0, 10).replace(/-/g, '')
    const rand  = Math.random().toString(36).substr(2, 4).toUpperCase()
    await supabase.from('ajustes_inventario').insert({
      numero_ajuste:    `AJ-${fecha}-${rand}`,
      referencia:       lote.referencia,
      cantidad:         Number(lote.cantidad_actual),
      tipo:             'NEGATIVO',
      estado:           'Aprobado',
      motivo:           'Destrucción cuarentena',
      observaciones:    payload.motivo ?? `Lote ${lote.numero_lote} destruido desde cuarentena`,
      aprobado_por:     'sistema',
      fecha_aprobacion: new Date().toISOString(),
    })
    await supabase.from('movimientos').insert({
      id_evento:       `MOV-${fecha}-${rand}`,
      fecha:            new Date().toISOString().split('T')[0],
      tipo_movimiento: 'SALIDA',
      referencia:       lote.referencia,
      cantidad:         Number(lote.cantidad_actual),
      context:          `Destrucción lote cuarentena ${lote.numero_lote}`,
      usuario:          'sistema',
    })
  }

  revalidatePath('/inventario/cuarentena')
  revalidatePath('/inventario/lotes')
  revalidatePath('/inventario')
}

// ── CIERRE DE MES (5.24) ──────────────────────────────────────────────────────

/**
 * Genera un snapshot de valorización del inventario para el período indicado.
 * Falla si ya existe un cierre para ese período.
 */
export async function guardarCierreMes(periodo: string): Promise<void> {
  if (!periodo.match(/^\d{4}-\d{2}$/)) throw new Error('Período inválido — usa formato YYYY-MM')

  // Verificar duplicado
  const { data: existe } = await supabase
    .from('cierres_mes')
    .select('id')
    .eq('periodo', periodo)
    .maybeSingle()
  if (existe) throw new Error(`Ya existe un cierre para el período ${periodo}`)

  // Stock actual
  const { data: inv } = await supabase
    .from('inventario_resumen')
    .select('referencia, cantidad_total')
    .gt('cantidad_total', 0)
  const invArr = inv ?? []
  const refs   = [...new Set(invArr.map((r: any) => r.referencia as string))]

  // Costos
  const costoMap: Record<string, number> = {}
  if (refs.length > 0) {
    const { data: prods } = await supabase
      .from('productos')
      .select('referencia, costo_promedio_cop, costo_unitario')
      .in('referencia', refs)
    ;(prods ?? []).forEach((p: any) => {
      costoMap[p.referencia] = Number(p.costo_promedio_cop ?? p.costo_unitario ?? 0)
    })
  }

  const snapshot = invArr.map((r: any) => ({
    referencia: r.referencia,
    stock:      Number(r.cantidad_total),
    costo:      costoMap[r.referencia] ?? 0,
    valor:      Number(r.cantidad_total) * (costoMap[r.referencia] ?? 0),
  }))

  const totalUnidades = snapshot.reduce((s, r) => s + r.stock, 0)
  const valorTotal    = snapshot.reduce((s, r) => s + r.valor, 0)

  const { error } = await supabase.from('cierres_mes').insert({
    periodo,
    total_referencias: snapshot.length,
    total_unidades:    totalUnidades,
    valor_total:       valorTotal,
    snapshot,
    creado_por:        'sistema',
  })
  if (error) throw new Error(error.message)

  revalidatePath('/inventario/cierre-mes')
}

// ── CONSIGNACIÓN (5.20) ───────────────────────────────────────────────────────

type LineaConsignacion = {
  referencia:       string
  descripcion?:     string
  cantidad_enviada: number
  precio_unitario?: number
}

/**
 * Crea una nueva consignación con sus líneas de detalle.
 */
export async function crearConsignacion(payload: {
  tipo:               'PROPIA' | 'TERCEROS'
  tercero_nombre:     string
  tercero_id?:        string
  fecha_inicio:       string
  fecha_fin_estimada?: string
  condiciones?:       string
  observaciones?:     string
  lineas:             LineaConsignacion[]
}): Promise<{ id: string; numero: string }> {
  if (!payload.tercero_nombre?.trim()) throw new Error('El tercero es requerido')
  if (!payload.lineas?.length)         throw new Error('Agrega al menos una línea')

  const fecha = new Date().toISOString().slice(0, 10).replace(/-/g, '')
  const rand  = Math.random().toString(36).substr(2, 4).toUpperCase()
  const prefijo = payload.tipo === 'PROPIA' ? 'CP' : 'CT'
  const numero  = `${prefijo}-${fecha}-${rand}`

  const { data: consig, error: errC } = await supabase
    .from('consignaciones')
    .insert({
      numero_consignacion: numero,
      tipo:                payload.tipo,
      tercero_nombre:      payload.tercero_nombre.trim(),
      tercero_id:          payload.tercero_id ?? null,
      estado:              'Activa',
      fecha_inicio:        payload.fecha_inicio,
      fecha_fin_estimada:  payload.fecha_fin_estimada ?? null,
      condiciones:         payload.condiciones?.trim() ?? null,
      observaciones:       payload.observaciones?.trim() ?? null,
      creado_por:          'sistema',
    })
    .select('id')
    .single()

  if (errC || !consig) throw new Error(errC?.message ?? 'Error creando consignación')

  // Enriquecer líneas con descripción del maestro
  const refs = [...new Set(payload.lineas.map(l => l.referencia))]
  const descMap: Record<string, string> = {}
  if (refs.length > 0) {
    const { data: prods } = await supabase
      .from('productos')
      .select('referencia, descripcion')
      .in('referencia', refs)
    ;(prods ?? []).forEach((p: any) => { descMap[p.referencia] = p.descripcion ?? '' })
  }

  const lineas = payload.lineas.map(l => ({
    consignacion_id:  consig.id,
    referencia:       l.referencia.trim(),
    descripcion:      l.descripcion?.trim() || descMap[l.referencia] || null,
    cantidad_enviada: l.cantidad_enviada,
    precio_unitario:  l.precio_unitario ?? null,
  }))

  const { error: errL } = await supabase.from('consignaciones_detalle').insert(lineas)
  if (errL) throw new Error(errL.message)

  revalidatePath('/inventario/consignacion')
  return { id: consig.id, numero }
}

/**
 * Registra unidades vendidas en una línea de consignación.
 * Actualiza estado_linea automáticamente.
 */
export async function registrarVentaConsignacion(payload: {
  detalle_id:      string
  consignacion_id: string
  cantidad:        number
}): Promise<void> {
  if (payload.cantidad <= 0) throw new Error('Cantidad debe ser mayor a 0')

  // Leer estado actual
  const { data: linea } = await supabase
    .from('consignaciones_detalle')
    .select('cantidad_enviada, cantidad_vendida, cantidad_devuelta')
    .eq('id', payload.detalle_id)
    .single()

  if (!linea) throw new Error('Línea no encontrada')

  const enviada  = Number(linea.cantidad_enviada)
  const vendida  = Number(linea.cantidad_vendida)
  const devuelta = Number(linea.cantidad_devuelta)
  const pendiente = enviada - vendida - devuelta

  if (payload.cantidad > pendiente) throw new Error(`Solo hay ${pendiente} unidades pendientes`)

  const nuevaVendida = vendida + payload.cantidad
  const estadoLinea  = nuevaVendida + devuelta >= enviada ? 'Completa' : nuevaVendida > 0 ? 'Parcial' : 'Pendiente'

  const { error } = await supabase
    .from('consignaciones_detalle')
    .update({ cantidad_vendida: nuevaVendida, estado_linea: estadoLinea })
    .eq('id', payload.detalle_id)

  if (error) throw new Error(error.message)

  revalidatePath(`/inventario/consignacion/${payload.consignacion_id}`)
  revalidatePath('/inventario/consignacion')
}

/**
 * Registra unidades devueltas en una línea de consignación.
 */
export async function registrarDevolucionConsignacion(payload: {
  detalle_id:      string
  consignacion_id: string
  cantidad:        number
}): Promise<void> {
  if (payload.cantidad <= 0) throw new Error('Cantidad debe ser mayor a 0')

  const { data: linea } = await supabase
    .from('consignaciones_detalle')
    .select('cantidad_enviada, cantidad_vendida, cantidad_devuelta')
    .eq('id', payload.detalle_id)
    .single()

  if (!linea) throw new Error('Línea no encontrada')

  const enviada  = Number(linea.cantidad_enviada)
  const vendida  = Number(linea.cantidad_vendida)
  const devuelta = Number(linea.cantidad_devuelta)
  const pendiente = enviada - vendida - devuelta

  if (payload.cantidad > pendiente) throw new Error(`Solo hay ${pendiente} unidades pendientes de devolución`)

  const nuevaDevuelta = devuelta + payload.cantidad
  const estadoLinea   = vendida + nuevaDevuelta >= enviada ? 'Completa' : nuevaDevuelta > 0 ? 'Parcial' : 'Pendiente'

  const { error } = await supabase
    .from('consignaciones_detalle')
    .update({ cantidad_devuelta: nuevaDevuelta, estado_linea: estadoLinea })
    .eq('id', payload.detalle_id)

  if (error) throw new Error(error.message)

  revalidatePath(`/inventario/consignacion/${payload.consignacion_id}`)
  revalidatePath('/inventario/consignacion')
}

/** Cambia el estado de una consignación (Liquidada / Cerrada). */
export async function cambiarEstadoConsignacion(id: string, estado: 'Liquidada' | 'Cerrada'): Promise<void> {
  const { error } = await supabase
    .from('consignaciones')
    .update({ estado, updated_at: new Date().toISOString() })
    .eq('id', id)
  if (error) throw new Error(error.message)
  revalidatePath('/inventario/consignacion')
  revalidatePath(`/inventario/consignacion/${id}`)
}

/**
 * Reversa (elimina) un cierre de mes para permitir correcciones.
 */
export async function reversarCierreMes(id: string): Promise<void> {
  if (!id) throw new Error('ID requerido')
  const { error } = await supabase
    .from('cierres_mes')
    .delete()
    .eq('id', id)
  if (error) throw new Error(error.message)
  revalidatePath('/inventario/cierre-mes')
}

// ══════════════════════════════════════════════════════════════
// FASE 6 — FACTURACIÓN Y CARTERA
// ══════════════════════════════════════════════════════════════

/** Obtiene el próximo consecutivo para facturas/pagos/notas y lo incrementa. */
async function nextConsecutivo(clave: string): Promise<number> {
  const { data } = await supabase
    .from('parametros_sistema')
    .select('valor')
    .eq('clave', clave)
    .single()
  const siguiente = (parseInt(data?.valor ?? '0', 10)) + 1
  await supabase
    .from('parametros_sistema')
    .update({ valor: String(siguiente) })
    .eq('clave', clave)
  return siguiente
}

function padNum(n: number, digits = 4): string {
  return String(n).padStart(digits, '0')
}

function anioActual(): string {
  return new Date().getFullYear().toString()
}

// ── CREAR FACTURA ─────────────────────────────────────────────
export type LineaFacturaInput = {
  referencia?: string
  descripcion: string
  cantidad: number
  precio_unitario: number
  descuento_pct?: number
  iva_pct?: number
  despacho_id?: string
}

export type CuotaInput = {
  numero_cuota: number
  fecha_vencimiento: string   // ISO date string
  valor: number
}

export type CrearFacturaPayload = {
  cotizacion_id?: string
  pedido_id?: string
  cliente_id: string
  comercial?: string
  fecha_emision?: string
  fecha_vencimiento?: string
  moneda_origen?: string        // COP | USD | EUR
  trm_aplicada?: number
  descuento_pct?: number
  iva_pct?: number
  // Retenciones
  rte_fuente?: number
  rte_iva?: number
  rte_ica?: number
  // Anticipos a aplicar (IDs de cotizaciones_abonos)
  anticipos_ids?: string[]
  // Líneas
  lineas: LineaFacturaInput[]
  // Cuotas opcionales
  cuotas?: CuotaInput[]
  // Extras
  observaciones?: string
  condiciones_pago?: string
}

export async function crearFactura(payload: CrearFacturaPayload): Promise<{ factura_id: string; numero_factura: string }> {
  const consecutivo = await nextConsecutivo('consecutivo_facturas')
  const numero_factura = `F-${anioActual()}-${padNum(consecutivo)}`

  // ── Calcular totales ──
  const descPct = payload.descuento_pct ?? 0
  const ivaPct  = payload.iva_pct ?? 19

  let subtotal = 0
  const lineasCalc = (payload.lineas ?? []).map((l, i) => {
    const lineaIvaPct  = l.iva_pct ?? ivaPct
    const lineaDescPct = l.descuento_pct ?? 0
    const valor_neto   = l.cantidad * l.precio_unitario * (1 - lineaDescPct / 100)
    const iva_valor    = valor_neto * (lineaIvaPct / 100)
    const total_linea  = valor_neto + iva_valor
    subtotal += valor_neto
    return {
      referencia:      l.referencia ?? null,
      descripcion:     l.descripcion,
      cantidad:        l.cantidad,
      precio_unitario: l.precio_unitario,
      descuento_pct:   lineaDescPct,
      valor_neto,
      iva_pct:         lineaIvaPct,
      iva_valor,
      total_linea,
      despacho_id:     l.despacho_id ?? null,
      orden:           i,
    }
  })

  const descuento_valor = subtotal * (descPct / 100)
  const subtotal_neto   = subtotal - descuento_valor
  const iva_valor       = lineasCalc.reduce((s, l) => s + l.iva_valor, 0)
  const total_bruto     = subtotal_neto + iva_valor

  const rte_fuente      = payload.rte_fuente ?? 0
  const rte_iva         = payload.rte_iva ?? 0
  const rte_ica         = payload.rte_ica ?? 0
  const total_retenciones = rte_fuente + rte_iva + rte_ica
  const total_neto      = total_bruto - total_retenciones

  // ── Anticipos ──
  let anticipos_aplicados = 0
  if (payload.anticipos_ids && payload.anticipos_ids.length > 0) {
    const { data: abonos } = await supabase
      .from('cotizaciones_abonos')
      .select('id, monto')
      .in('id', payload.anticipos_ids)
    anticipos_aplicados = (abonos ?? []).reduce((s, a) => s + Number(a.monto), 0)
  }

  const saldo_pendiente = Math.max(total_neto - anticipos_aplicados, 0)
  const estado_inicial  = saldo_pendiente <= 0 ? 'Pagada' : 'Emitida'

  // ── Insertar factura ──
  const { data: factura, error: errFac } = await supabase
    .from('facturas')
    .insert({
      numero_factura,
      cotizacion_id:        payload.cotizacion_id ?? null,
      pedido_id:            payload.pedido_id ?? null,
      cliente_id:           payload.cliente_id,
      comercial:            payload.comercial ?? null,
      fecha_emision:        payload.fecha_emision ?? new Date().toISOString(),
      fecha_vencimiento:    payload.fecha_vencimiento ?? null,
      moneda_origen:        payload.moneda_origen ?? 'COP',
      trm_aplicada:         payload.trm_aplicada ?? 1,
      subtotal,
      descuento_pct:        descPct,
      descuento_valor,
      subtotal_neto,
      iva_pct:              ivaPct,
      iva_valor,
      rte_fuente,
      rte_iva,
      rte_ica,
      total_retenciones,
      total_bruto,
      total_neto,
      anticipos_aplicados,
      total_pagado:         0,
      saldo_pendiente,
      estado:               estado_inicial,
      observaciones:        payload.observaciones ?? null,
      condiciones_pago:     payload.condiciones_pago ?? null,
    })
    .select('id')
    .single()

  if (errFac) throw new Error(errFac.message)
  const factura_id = factura.id

  // ── Insertar líneas ──
  if (lineasCalc.length > 0) {
    const { error: errDet } = await supabase
      .from('facturas_detalle')
      .insert(lineasCalc.map(l => ({ ...l, factura_id })))
    if (errDet) throw new Error(errDet.message)
  }

  // ── Insertar cuotas ──
  if (payload.cuotas && payload.cuotas.length > 0) {
    const { error: errCuotas } = await supabase
      .from('facturas_cuotas')
      .insert(payload.cuotas.map(c => ({
        factura_id,
        numero_cuota:      c.numero_cuota,
        fecha_vencimiento: c.fecha_vencimiento,
        valor:             c.valor,
        estado:            'Pendiente',
      })))
    if (errCuotas) throw new Error(errCuotas.message)
  }

  // ── Vincular anticipos ──
  if (payload.anticipos_ids && payload.anticipos_ids.length > 0) {
    const { data: abonos } = await supabase
      .from('cotizaciones_abonos')
      .select('id, monto, concepto')
      .in('id', payload.anticipos_ids)
    if (abonos && abonos.length > 0) {
      await supabase.from('facturas_anticipos').insert(
        abonos.map(a => ({
          factura_id,
          cotizacion_abono_id: a.id,
          monto: Number(a.monto),
          descripcion: a.concepto ?? 'Anticipo',
        }))
      )
    }
  }

  // ── Actualizar cotizacion y/o pedido con referencia a factura ──
  if (payload.cotizacion_id) {
    await supabase
      .from('cotizaciones')
      .update({ factura_id })
      .eq('id', payload.cotizacion_id)
  }
  if (payload.pedido_id) {
    await supabase
      .from('pedidos')
      .update({ factura_id })
      .eq('id', payload.pedido_id)
  }

  revalidatePath('/finanzas/facturas')
  revalidatePath('/ventas/saldos')
  revalidatePath('/ventas/pedidos')
  return { factura_id, numero_factura }
}

// ── REGISTRAR PAGO (una o varias facturas) ────────────────────
export type PagoFacturaInput = {
  factura_id: string
  monto_aplicado: number
  rte_fuente_cert?: number
  rte_iva_cert?: number
  rte_ica_cert?: number
}

export type RegistrarPagoPayload = {
  cliente_id: string
  fecha_pago?: string
  monto_total: number
  metodo_pago: string
  referencia_bancaria?: string
  banco?: string
  comprobante_url?: string
  observaciones?: string
  distribuciones: PagoFacturaInput[]   // una o varias facturas
}

export async function registrarPago(payload: RegistrarPagoPayload): Promise<{ pago_id: string; numero_pago: string; numero_recibo: string }> {
  const consP  = await nextConsecutivo('consecutivo_pagos')
  const numero_pago   = `PAG-${anioActual()}-${padNum(consP)}`
  const numero_recibo = `RC-${anioActual()}-${padNum(consP)}`

  // ── Insertar pago ──
  const { data: pago, error: errPago } = await supabase
    .from('pagos')
    .insert({
      numero_pago,
      cliente_id:          payload.cliente_id,
      fecha_pago:          payload.fecha_pago ?? new Date().toISOString(),
      monto_total:         payload.monto_total,
      metodo_pago:         payload.metodo_pago,
      referencia_bancaria: payload.referencia_bancaria ?? null,
      banco:               payload.banco ?? null,
      comprobante_url:     payload.comprobante_url ?? null,
      observaciones:       payload.observaciones ?? null,
      estado:              'Aplicado',
    })
    .select('id')
    .single()
  if (errPago) throw new Error(errPago.message)
  const pago_id = pago.id

  // ── Distribuir a facturas ──
  for (const dist of payload.distribuciones) {
    await supabase.from('pagos_facturas').insert({
      pago_id,
      factura_id:       dist.factura_id,
      monto_aplicado:   dist.monto_aplicado,
      rte_fuente_cert:  dist.rte_fuente_cert ?? 0,
      rte_iva_cert:     dist.rte_iva_cert ?? 0,
      rte_ica_cert:     dist.rte_ica_cert ?? 0,
    })

    // Actualizar totales de la factura
    const { data: fac } = await supabase
      .from('facturas')
      .select('total_neto, anticipos_aplicados, total_pagado, saldo_pendiente, id')
      .eq('id', dist.factura_id)
      .single()
    if (fac) {
      const nuevo_total_pagado  = Number(fac.total_pagado) + dist.monto_aplicado
      const nuevo_saldo         = Math.max(
        Number(fac.total_neto) - Number(fac.anticipos_aplicados) - nuevo_total_pagado,
        0
      )
      const nuevo_estado = nuevo_saldo <= 0 ? 'Pagada'
        : nuevo_total_pagado > 0 ? 'Parcialmente Pagada'
        : 'Emitida'
      await supabase.from('facturas').update({
        total_pagado:     nuevo_total_pagado,
        saldo_pendiente:  nuevo_saldo,
        estado:           nuevo_estado,
        updated_at:       new Date().toISOString(),
      }).eq('id', dist.factura_id)

      // Actualizar cuotas si existen
      const { data: cuotas } = await supabase
        .from('facturas_cuotas')
        .select('id, valor, valor_pagado, estado')
        .eq('factura_id', dist.factura_id)
        .eq('estado', 'Pendiente')
        .order('numero_cuota', { ascending: true })
      if (cuotas && cuotas.length > 0) {
        let restante = dist.monto_aplicado
        for (const cuota of cuotas) {
          if (restante <= 0) break
          const falta = Number(cuota.valor) - Number(cuota.valor_pagado)
          const aplicar = Math.min(restante, falta)
          const nuevo_pagado_cuota = Number(cuota.valor_pagado) + aplicar
          const nuevo_estado_cuota = nuevo_pagado_cuota >= Number(cuota.valor) ? 'Pagada'
            : nuevo_pagado_cuota > 0 ? 'Parcial' : 'Pendiente'
          await supabase.from('facturas_cuotas').update({
            valor_pagado: nuevo_pagado_cuota,
            estado:       nuevo_estado_cuota,
          }).eq('id', cuota.id)
          restante -= aplicar
        }
      }
    }
  }

  // ── Generar recibo de caja ──
  const montoTotal = payload.distribuciones.reduce((s, d) => s + d.monto_aplicado, 0)
  await supabase.from('recibos_caja').insert({
    numero_recibo,
    pago_id,
    cliente_id: payload.cliente_id,
    valor:      montoTotal,
    concepto:   `Pago ${payload.metodo_pago}${payload.referencia_bancaria ? ' – Ref: ' + payload.referencia_bancaria : ''}`,
  })

  revalidatePath('/finanzas/facturas')
  revalidatePath('/finanzas/cartera')
  revalidatePath('/finanzas/pagos')
  return { pago_id, numero_pago, numero_recibo }
}

// ── CAMBIAR ESTADO DE FACTURA ─────────────────────────────────
export async function cambiarEstadoFactura(
  factura_id: string,
  nuevo_estado: 'Borrador' | 'Emitida' | 'Anulada'
): Promise<void> {
  const { error } = await supabase
    .from('facturas')
    .update({ estado: nuevo_estado, updated_at: new Date().toISOString() })
    .eq('id', factura_id)
  if (error) throw new Error(error.message)
  revalidatePath('/finanzas/facturas')
  revalidatePath(`/finanzas/facturas/${factura_id}`)
}

// ── CREAR NOTA CRÉDITO ────────────────────────────────────────
export async function crearNotaCredito(payload: {
  factura_id: string
  cliente_id: string
  motivo: 'Devolución' | 'Descuento posterior' | 'Anulación' | 'Precio incorrecto' | 'Otro'
  descripcion?: string
  valor: number
}): Promise<{ nota_id: string; numero_nota: string }> {
  const cons = await nextConsecutivo('consecutivo_notas_credito')
  const numero_nota = `NC-${anioActual()}-${padNum(cons)}`

  const { data, error } = await supabase
    .from('notas_credito')
    .insert({
      numero_nota,
      factura_id:  payload.factura_id,
      cliente_id:  payload.cliente_id,
      motivo:      payload.motivo,
      descripcion: payload.descripcion ?? null,
      valor:       payload.valor,
      estado:      'Emitida',
    })
    .select('id')
    .single()
  if (error) throw new Error(error.message)

  // Si es anulación → cambiar estado factura a Anulada
  if (payload.motivo === 'Anulación') {
    await supabase.from('facturas').update({
      estado: 'Anulada', updated_at: new Date().toISOString()
    }).eq('id', payload.factura_id)
  }

  revalidatePath('/finanzas/facturas')
  revalidatePath(`/finanzas/facturas/${payload.factura_id}`)
  revalidatePath('/finanzas/notas-credito')
  return { nota_id: data.id, numero_nota }
}

// ── CREAR NOTA DÉBITO ─────────────────────────────────────────
export async function crearNotaDebito(payload: {
  factura_id: string
  cliente_id: string
  motivo: 'Ajuste de precio' | 'Intereses de mora' | 'Gastos adicionales' | 'Otro'
  descripcion?: string
  valor: number
  tasa_mora_pct?: number
  dias_mora?: number
}): Promise<{ nota_id: string; numero_nota: string }> {
  const cons = await nextConsecutivo('consecutivo_notas_debito')
  const numero_nota = `ND-${anioActual()}-${padNum(cons)}`

  const { data, error } = await supabase
    .from('notas_debito')
    .insert({
      numero_nota,
      factura_id:    payload.factura_id,
      cliente_id:    payload.cliente_id,
      motivo:        payload.motivo,
      descripcion:   payload.descripcion ?? null,
      valor:         payload.valor,
      tasa_mora_pct: payload.tasa_mora_pct ?? null,
      dias_mora:     payload.dias_mora ?? null,
      estado:        'Emitida',
    })
    .select('id')
    .single()
  if (error) throw new Error(error.message)

  // Suma el valor de la nota al saldo de la factura
  const { data: fac } = await supabase
    .from('facturas')
    .select('saldo_pendiente')
    .eq('id', payload.factura_id)
    .single()
  if (fac) {
    const nuevo_saldo = Number(fac.saldo_pendiente) + payload.valor
    await supabase.from('facturas').update({
      saldo_pendiente: nuevo_saldo,
      updated_at: new Date().toISOString(),
    }).eq('id', payload.factura_id)
  }

  revalidatePath('/finanzas/facturas')
  revalidatePath(`/finanzas/facturas/${payload.factura_id}`)
  revalidatePath('/finanzas/notas-debito')
  return { nota_id: data.id, numero_nota }
}

// ── GUARDAR / ACTUALIZAR CONFIG RETENCIONES POR CLIENTE ───────
export async function guardarRetencionesCliente(payload: {
  tercero_id: string
  aplica_rte_fuente: boolean
  rte_fuente_pct: number
  rte_fuente_concepto: string
  aplica_rte_iva: boolean
  rte_iva_pct: number
  aplica_rte_ica: boolean
  rte_ica_pct: number
  rte_ica_municipio?: string
}): Promise<void> {
  const { error } = await supabase
    .from('retenciones_config')
    .upsert({
      tercero_id:           payload.tercero_id,
      aplica_rte_fuente:    payload.aplica_rte_fuente,
      rte_fuente_pct:       payload.rte_fuente_pct,
      rte_fuente_concepto:  payload.rte_fuente_concepto,
      aplica_rte_iva:       payload.aplica_rte_iva,
      rte_iva_pct:          payload.rte_iva_pct,
      aplica_rte_ica:       payload.aplica_rte_ica,
      rte_ica_pct:          payload.rte_ica_pct,
      rte_ica_municipio:    payload.rte_ica_municipio ?? null,
      updated_at:           new Date().toISOString(),
    }, { onConflict: 'tercero_id' })
  if (error) throw new Error(error.message)
  revalidatePath('/terceros')
}

// ── MARCAR FACTURAS VENCIDAS (cron / llamado manual) ──────────
export async function marcarFacturasVencidas(): Promise<{ marcadas: number }> {
  const hoy = new Date().toISOString().slice(0, 10)
  const { data, error } = await supabase
    .from('facturas')
    .update({ estado: 'Vencida', updated_at: new Date().toISOString() })
    .in('estado', ['Emitida', 'Parcialmente Pagada'])
    .lt('fecha_vencimiento', hoy)
    .select('id')
  if (error) throw new Error(error.message)
  revalidatePath('/finanzas/cartera')
  revalidatePath('/finanzas/facturas')
  return { marcadas: (data ?? []).length }
}
