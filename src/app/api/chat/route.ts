import Anthropic from '@anthropic-ai/sdk'
import { supabase } from '@/lib/supabase'
import { NextResponse } from 'next/server'

// ─── Cliente Anthropic ────────────────────────────────────────────────────────
const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
})

// ─── System Prompt ────────────────────────────────────────────────────────────
const SYSTEM = `Eres el asistente inteligente de Lanuit Cloud — un sistema de gestión de inventario comercial multibodega.

Tu misión es responder preguntas del equipo sobre cualquier módulo del sistema: inventario, productos, movimientos, reservas, cotizaciones, saldos de cartera, proyectos, terceros, pedidos, compras, ubicaciones, muestras y transacciones.

Pautas:
- Responde siempre en español, de forma directa y concisa.
- Formatea los montos en COP con puntos de miles (ej: $2.300.000).
- Si el stock es 0 o negativo, señálalo con ⚠️.
- Si hay reservas activas sobre un producto, menciónalas al reportar el stock.
- Para preguntas ambiguas, infiere la intención y usa la herramienta más adecuada.
- Cuando reportes múltiples registros, usa listas claras con viñetas.
- Si una consulta puede cruzar varios módulos (ej: cotizaciones + saldo de un cliente), encadena las herramientas necesarias.
- Para saldos de cartera, usa ver_saldos_cartera. Para el detalle de líneas de una cotización, usa ver_detalle_cotizacion.
- Siempre menciona el saldo pendiente cuando reportes cartera, y alerta si hay cuentas con más de 30 días de antigüedad.`

// ─── Definición de herramientas ───────────────────────────────────────────────
const TOOLS: Anthropic.Tool[] = [
  // ── Inventario ──────────────────────────────────────────────────────────────
  {
    name: 'buscar_producto',
    description: 'Busca productos en el maestro por referencia o palabras clave de la descripción.',
    input_schema: {
      type: 'object' as const,
      properties: {
        query: { type: 'string', description: 'Texto de búsqueda: referencia parcial o palabras de la descripción' },
      },
      required: ['query'],
    },
  },
  {
    name: 'consultar_stock',
    description: 'Consulta el stock actual de una referencia específica incluyendo reservas activas.',
    input_schema: {
      type: 'object' as const,
      properties: {
        referencia: { type: 'string', description: 'Código exacto de referencia del producto' },
      },
      required: ['referencia'],
    },
  },
  {
    name: 'listar_stock_bajo',
    description: 'Lista productos con stock en cero, negativo o por debajo del mínimo configurado.',
    input_schema: {
      type: 'object' as const,
      properties: {
        limite: { type: 'number', description: 'Máximo de productos a retornar (default 20)' },
      },
    },
  },
  {
    name: 'ver_movimientos',
    description: 'Historial de movimientos de inventario (entradas, salidas, traslados, ajustes) de un producto.',
    input_schema: {
      type: 'object' as const,
      properties: {
        referencia: { type: 'string', description: 'Referencia exacta del producto' },
        dias: { type: 'number', description: 'Días hacia atrás (default 30, máximo 90)' },
      },
      required: ['referencia'],
    },
  },
  {
    name: 'ver_reservas',
    description: 'Reservas activas de inventario. Opcional: filtrar por referencia.',
    input_schema: {
      type: 'object' as const,
      properties: {
        referencia: { type: 'string', description: 'Referencia del producto (opcional)' },
      },
    },
  },
  {
    name: 'resumen_inventario',
    description: 'Resumen general del sistema: productos, movimientos recientes, cotizaciones abiertas.',
    input_schema: { type: 'object' as const, properties: {} },
  },
  {
    name: 'ver_ubicaciones',
    description: 'Lista las ubicaciones/bodegas del sistema con su estado activo/inactivo.',
    input_schema: {
      type: 'object' as const,
      properties: {
        solo_activas: { type: 'boolean', description: 'Si true, solo muestra ubicaciones activas (default true)' },
      },
    },
  },
  // ── Ventas / Cotizaciones ───────────────────────────────────────────────────
  {
    name: 'ver_cotizaciones',
    description: 'Cotizaciones filtradas por estado, tipo o cliente. Incluye número, proyecto, comercial y estado.',
    input_schema: {
      type: 'object' as const,
      properties: {
        estado: { type: 'string', description: 'Borrador | Enviada | Aprobada | Rechazada | Convertida FSM (opcional)' },
        tipo:   { type: 'string', description: 'Productos | Instalacion | Reparaciones (opcional)' },
        cliente: { type: 'string', description: 'Nombre o parte del nombre del cliente (opcional)' },
        limite: { type: 'number', description: 'Máximo a retornar (default 10)' },
      },
    },
  },
  {
    name: 'ver_pedidos',
    description: 'Pedidos FSM del sistema. Filtrar por estado o proyecto.',
    input_schema: {
      type: 'object' as const,
      properties: {
        estado:   { type: 'string', description: 'Estado del pedido (opcional)' },
        proyecto: { type: 'string', description: 'Nombre del proyecto (opcional)' },
        limite:   { type: 'number', description: 'Máximo a retornar (default 10)' },
      },
    },
  },
  // ── Proyectos ───────────────────────────────────────────────────────────────
  {
    name: 'ver_proyectos',
    description: 'Consulta proyectos del sistema. Filtrar por estado, fase CRM o nombre de cliente.',
    input_schema: {
      type: 'object' as const,
      properties: {
        estado:   { type: 'string', description: 'ACTIVO | COMPLETADO | PAUSADO | CANCELADO (opcional)' },
        fase_crm: { type: 'string', description: 'Fase CRM: FASE_1 Sin Contactar, FASE_2 Prospecto Contactado, FASE_3 Propuesta Comercial, FASE_4 Confirmación de Venta, FASE_5 Proceso Logístico, FASE_6 Entregado (opcional)' },
        cliente:  { type: 'string', description: 'Nombre o parte del nombre del cliente (opcional)' },
        comercial:{ type: 'string', description: 'Nombre del comercial asignado (opcional)' },
        limite:   { type: 'number', description: 'Máximo a retornar (default 15)' },
      },
    },
  },
  // ── Terceros ────────────────────────────────────────────────────────────────
  {
    name: 'ver_terceros',
    description: 'Busca clientes, proveedores u otros terceros por nombre, tipo o ciudad.',
    input_schema: {
      type: 'object' as const,
      properties: {
        query:        { type: 'string', description: 'Nombre o parte del nombre (opcional)' },
        tipo_tercero: { type: 'string', description: 'CLIENTE | PROVEEDOR | AMBOS | OTRO (opcional)' },
        ciudad:       { type: 'string', description: 'Ciudad (opcional)' },
        comercial:    { type: 'string', description: 'Comercial asignado (opcional)' },
        limite:       { type: 'number', description: 'Máximo a retornar (default 15)' },
      },
    },
  },
  // ── Compras ────────────────────────────────────────────────────────────────
  {
    name: 'ver_compras',
    description: 'Consulta compras/recepciones de inventario. Filtrar por referencia o estado.',
    input_schema: {
      type: 'object' as const,
      properties: {
        referencia: { type: 'string', description: 'Referencia del producto (opcional)' },
        estado:     { type: 'string', description: 'Estado de la compra (opcional)' },
        limite:     { type: 'number', description: 'Máximo a retornar (default 10)' },
      },
    },
  },
  // ── Muestras ───────────────────────────────────────────────────────────────
  {
    name: 'ver_muestras',
    description: 'Consulta muestras enviadas o en proceso. Filtrar por estado o cliente.',
    input_schema: {
      type: 'object' as const,
      properties: {
        estado:  { type: 'string', description: 'Estado de la muestra (opcional)' },
        cliente: { type: 'string', description: 'Nombre del cliente (opcional)' },
        limite:  { type: 'number', description: 'Máximo a retornar (default 10)' },
      },
    },
  },
  // ── Transacciones ──────────────────────────────────────────────────────────
  {
    name: 'ver_transacciones',
    description: 'Consulta transacciones de inventario recientes. Filtrar por tipo o referencia.',
    input_schema: {
      type: 'object' as const,
      properties: {
        referencia: { type: 'string', description: 'Referencia del producto (opcional)' },
        tipo:       { type: 'string', description: 'Tipo de transacción (opcional)' },
        dias:       { type: 'number', description: 'Días hacia atrás (default 30)' },
        limite:     { type: 'number', description: 'Máximo a retornar (default 15)' },
      },
    },
  },
  // ── Saldos de cartera ──────────────────────────────────────────────────────
  {
    name: 'ver_saldos_cartera',
    description: 'Consulta el estado de cartera (cuentas por cobrar): cotizaciones aprobadas con su total, abonos recibidos, saldo pendiente y antigüedad en días. Muestra KPIs globales y detalle por cliente o comercial.',
    input_schema: {
      type: 'object' as const,
      properties: {
        cliente:   { type: 'string', description: 'Nombre o parte del nombre del cliente (opcional)' },
        comercial: { type: 'string', description: 'Nombre del comercial (opcional)' },
        solo_pendientes: {
          type: 'boolean',
          description: 'Si true, solo muestra cotizaciones con saldo > 0 (default true)',
        },
        antiguedad_min: {
          type: 'number',
          description: 'Filtrar por antigüedad mínima en días desde la aprobación (opcional)',
        },
        limite: { type: 'number', description: 'Máximo de registros a retornar (default 15)' },
      },
    },
  },
  // ── Detalle de cotización ──────────────────────────────────────────────────
  {
    name: 'ver_detalle_cotizacion',
    description: 'Muestra el detalle completo de una cotización: datos generales, líneas de producto con cantidades y precios, subtotal, IVA, total, abonos registrados y saldo pendiente.',
    input_schema: {
      type: 'object' as const,
      properties: {
        numero_cotizacion: {
          type: 'string',
          description: 'Número exacto de la cotización (ej: COT-20240312-001)',
        },
      },
      required: ['numero_cotizacion'],
    },
  },
]

// ─── Helpers ──────────────────────────────────────────────────────────────────
function fmtNum(n: number | null | undefined): string {
  if (n == null) return '0'
  return Number(n).toLocaleString('es-CO')
}

function fmtCOP(n: number | null | undefined): string {
  if (n == null || n === 0) return '—'
  if (n >= 1_000_000_000) return `$${(n / 1_000_000_000).toFixed(1)}B`
  if (n >= 1_000_000)     return `$${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1_000)         return `$${(n / 1_000).toFixed(0)}K`
  return `$${n.toLocaleString('es-CO')}`
}

// ─── Implementación de herramientas ───────────────────────────────────────────

async function buscarProducto(query: string): Promise<string> {
  const { data, error } = await supabase
    .from('productos')
    .select('referencia, descripcion, marca, linea, unidad_medida, activo, precio_venta, stock_min, lead_time_dias')
    .or(`referencia.ilike.%${query}%,descripcion.ilike.%${query}%`)
    .limit(10)

  if (error) return `Error al buscar: ${error.message}`
  if (!data?.length) return `No se encontraron productos para "${query}".`

  const lineas = data.map(p => {
    const precio = p.precio_venta ? `$${fmtNum(p.precio_venta)}` : 'sin precio'
    const lead   = p.lead_time_dias ? ` | Lead: ${p.lead_time_dias}d` : ''
    const inact  = !p.activo ? ' [INACTIVO]' : ''
    return `• ${p.referencia}: ${p.descripcion ?? 'sin descripción'} (${p.marca ?? 'N/A'}, ${p.unidad_medida ?? 'UND'}, ${precio}${lead})${inact}`
  })

  return `Productos encontrados (${data.length}):\n${lineas.join('\n')}`
}

async function consultarStock(referencia: string): Promise<string> {
  const { data: prod } = await supabase
    .from('productos')
    .select('referencia, descripcion, marca, unidad_medida, stock_min, stock_max, stock_seguridad, precio_venta, lead_time_dias')
    .ilike('referencia', referencia)
    .limit(3)

  if (!prod?.length) return `Referencia "${referencia}" no encontrada. Usa buscar_producto para encontrar la referencia correcta.`

  let resultado = ''
  for (const p of prod) {
    resultado += `📦 ${p.referencia} — ${p.descripcion ?? ''}\n`
    resultado += `   Marca: ${p.marca ?? 'N/A'} | Unidad: ${p.unidad_medida ?? 'UND'}\n`
    if (p.precio_venta) resultado += `   Precio venta: $${fmtNum(p.precio_venta)}\n`

    const { data: inv } = await supabase
      .from('inventario_resumen')
      .select('*')
      .eq('referencia', p.referencia)

    if (inv?.length) {
      for (const i of inv) {
        const ubicacion    = i.bodega ?? i.ubicacion ?? i.ubicacion_id ?? ''
        const stockActual  = i.stock_actual ?? i.cantidad ?? i.total ?? i.disponible ?? null
        const stockDisp    = i.stock_disponible ?? i.disponible ?? null
        if (stockActual != null) {
          const badge = Number(stockActual) <= 0 ? '⚠️ ' : ''
          resultado += `   ${badge}Stock actual: **${fmtNum(stockActual)}** ${p.unidad_medida ?? 'UND'}`
          if (ubicacion) resultado += ` · ${ubicacion}`
          resultado += '\n'
        }
        if (stockDisp != null && stockDisp !== stockActual) {
          resultado += `   Disponible: ${fmtNum(stockDisp)} ${p.unidad_medida ?? 'UND'}\n`
        }
      }
    } else {
      const { data: movs } = await supabase.from('movimientos').select('tipo_movimiento, cantidad').eq('referencia', p.referencia)
      if (movs?.length) {
        const entradas = ['ENTRADA', 'AJUSTE_ENTRADA', 'RECEPCION']
        const salidas  = ['SALIDA', 'AJUSTE_SALIDA']
        let stock = 0
        for (const m of movs) {
          const q = Number(m.cantidad)
          const t = (m.tipo_movimiento ?? '').toUpperCase()
          if (entradas.includes(t)) stock += q
          else if (salidas.includes(t)) stock -= q
        }
        resultado += `   ${stock <= 0 ? '⚠️ ' : ''}Stock calculado: **${fmtNum(stock)}** ${p.unidad_medida ?? 'UND'}\n`
      } else {
        resultado += `   Sin datos de inventario disponibles\n`
      }
    }

    const { data: reservas } = await supabase.from('reservas').select('cantidad, proyecto').eq('producto', p.referencia).eq('estado', 'ACTIVA')
    if (reservas?.length) {
      const totalRes = reservas.reduce((s, r) => s + Number(r.cantidad), 0)
      resultado += `   ⏳ Reservado: ${fmtNum(totalRes)} ${p.unidad_medida ?? 'UND'} en ${reservas.length} reserva(s)\n`
    }

    if (p.stock_min) resultado += `   Stock mínimo: ${fmtNum(p.stock_min)} | Seguridad: ${fmtNum(p.stock_seguridad ?? null)}\n`
    if (p.lead_time_dias) resultado += `   Lead time: ${p.lead_time_dias} días\n`
    resultado += '\n'
  }

  return resultado.trim()
}

async function listarStockBajo(limite: number = 20): Promise<string> {
  const { data: prods } = await supabase
    .from('productos').select('referencia, descripcion, marca, unidad_medida, stock_min')
    .eq('activo', true).not('stock_min', 'is', null).gt('stock_min', 0).limit(50)

  if (!prods?.length) return 'No se encontraron productos con stock mínimo configurado.'

  const refs = prods.map(p => p.referencia)
  const { data: inv } = await supabase.from('inventario_resumen').select('referencia, stock_actual, cantidad, total').in('referencia', refs)

  const invMap = new Map<string, number>()
  for (const i of (inv ?? [])) invMap.set(i.referencia, Number(i.stock_actual ?? i.cantidad ?? i.total ?? 0))

  const alertas = prods
    .map(p => ({ ...p, stockActual: invMap.get(p.referencia) ?? 0 }))
    .filter(p => p.stockActual <= (p.stock_min ?? 0))
    .sort((a, b) => a.stockActual - b.stockActual)
    .slice(0, limite)

  if (!alertas.length) return '✅ Todos los productos con stock mínimo configurado están dentro del rango.'

  const lineas = alertas.map(p => {
    const badge = p.stockActual <= 0 ? '🔴' : '🟡'
    return `${badge} ${p.referencia}: stock ${fmtNum(p.stockActual)} / mínimo ${fmtNum(p.stock_min)} ${p.unidad_medida ?? 'UND'} — ${p.descripcion ?? ''}`
  })

  return `Productos con stock bajo o agotado (${alertas.length}):\n${lineas.join('\n')}`
}

async function verMovimientos(referencia: string, dias: number = 30): Promise<string> {
  const desde = new Date()
  desde.setDate(desde.getDate() - Math.min(dias, 90))

  const { data, error } = await supabase
    .from('movimientos')
    .select('id_evento, fecha, tipo_movimiento, cantidad, ubicacion_origen, ubicacion_destino, proyecto_id, context, usuario')
    .eq('referencia', referencia)
    .gte('fecha', desde.toISOString().slice(0, 10))
    .order('fecha', { ascending: false })
    .limit(20)

  if (error) return `Error: ${error.message}`
  if (!data?.length) return `Sin movimientos para "${referencia}" en los últimos ${dias} días.`

  const lineas = data.map(m => {
    const ubi = [m.ubicacion_origen, m.ubicacion_destino].filter(Boolean).join(' → ')
    const ctx = m.context ? ` · ${m.context}` : ''
    return `• ${m.fecha} | ${m.tipo_movimiento} | ${fmtNum(m.cantidad)} uds${ubi ? ` | ${ubi}` : ''}${ctx}`
  })

  return `Movimientos de ${referencia} (últimos ${dias} días — ${data.length} registros):\n${lineas.join('\n')}`
}

async function verReservas(referencia?: string): Promise<string> {
  let query = supabase
    .from('reservas').select('id_reserva, producto, descripcion, cantidad, proyecto, estado, fecha, pedido_id')
    .eq('estado', 'ACTIVA').order('fecha', { ascending: false }).limit(25)

  if (referencia) query = query.eq('producto', referencia)

  const { data, error } = await query
  if (error) return `Error: ${error.message}`
  if (!data?.length) return referencia ? `Sin reservas activas para "${referencia}".` : 'No hay reservas activas.'

  const lineas = data.map(r =>
    `• ${r.id_reserva} | ${r.producto} | ${fmtNum(r.cantidad)} uds | Proyecto: ${r.proyecto ?? 'N/A'} | ${r.fecha ?? ''}`
  )
  const total = data.reduce((s, r) => s + Number(r.cantidad), 0)
  return `Reservas activas${referencia ? ` de ${referencia}` : ''} (${data.length} · total: ${fmtNum(total)} uds):\n${lineas.join('\n')}`
}

async function resumenInventario(): Promise<string> {
  const [
    { count: totalProductos },
    { count: totalActivos },
    { count: totalProyectos },
    { count: proyectosActivos },
    { count: totalTerceros },
    { data: movRecientes },
    { data: cotizaciones },
    { data: reservasActivas },
  ] = await Promise.all([
    supabase.from('productos').select('*', { count: 'exact', head: true }),
    supabase.from('productos').select('*', { count: 'exact', head: true }).eq('activo', true),
    supabase.from('proyectos').select('*', { count: 'exact', head: true }),
    supabase.from('proyectos').select('*', { count: 'exact', head: true }).eq('estado', 'ACTIVO'),
    supabase.from('terceros').select('*', { count: 'exact', head: true }).eq('activo', true),
    supabase.from('movimientos').select('tipo_movimiento, cantidad')
      .gte('fecha', new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10)).limit(200),
    supabase.from('cotizaciones').select('estado').in('estado', ['Borrador', 'Enviada', 'Aprobada']),
    supabase.from('reservas').select('cantidad', { count: 'exact', head: false }).eq('estado', 'ACTIVA').limit(1),
  ])

  const movStats: Record<string, number> = {}
  for (const m of movRecientes ?? []) movStats[m.tipo_movimiento] = (movStats[m.tipo_movimiento] ?? 0) + 1

  const cotStats: Record<string, number> = {}
  for (const c of cotizaciones ?? []) cotStats[c.estado] = (cotStats[c.estado] ?? 0) + 1

  let r = `📊 Resumen Lanuit Inventarios\n`
  r += `\nProductos:\n• Total: ${fmtNum(totalProductos)} | Activos: ${fmtNum(totalActivos)}\n`
  r += `\nProyectos:\n• Total: ${fmtNum(totalProyectos)} | Activos: ${fmtNum(proyectosActivos)}\n`
  r += `\nClientes / Terceros activos: ${fmtNum(totalTerceros)}\n`

  const totalReservas = reservasActivas?.length ?? 0
  if (totalReservas > 0) r += `\nReservas activas: ${totalReservas}\n`

  if (Object.keys(movStats).length) {
    r += `\nMovimientos (últimos 7 días):\n`
    for (const [tipo, count] of Object.entries(movStats)) r += `• ${tipo}: ${count}\n`
  }

  if (Object.keys(cotStats).length) {
    r += `\nCotizaciones abiertas:\n`
    for (const [estado, count] of Object.entries(cotStats)) r += `• ${estado}: ${count}\n`
  }

  return r
}

async function verUbicaciones(soloActivas: boolean = true): Promise<string> {
  let query = supabase.from('ubicaciones').select('id_ubicacion, nombre, tipo, bodega, activo').order('nombre')
  if (soloActivas) query = query.eq('activo', true)

  const { data, error } = await query.limit(50)
  if (error) return `Error: ${error.message}`
  if (!data?.length) return 'No se encontraron ubicaciones.'

  const lineas = data.map(u => {
    const inact = !u.activo ? ' [INACTIVA]' : ''
    const tipo  = u.tipo ? ` (${u.tipo})` : ''
    const bodega = u.bodega ? ` · Bodega: ${u.bodega}` : ''
    return `• ${u.id_ubicacion ?? ''} ${u.nombre}${tipo}${bodega}${inact}`
  })

  return `Ubicaciones${soloActivas ? ' activas' : ''} (${data.length}):\n${lineas.join('\n')}`
}

async function verCotizaciones(estado?: string, tipo?: string, cliente?: string, limite: number = 10): Promise<string> {
  let query = supabase
    .from('cotizaciones')
    .select('numero_cotizacion, nombre_proyecto, comercial_solicita, estado, tipo_cotizacion, fecha_solicitud, cliente_id')
    .order('created_at', { ascending: false })
    .limit(limite)

  if (estado)  query = query.eq('estado', estado)
  if (tipo)    query = query.eq('tipo_cotizacion', tipo)

  const { data, error } = await query
  if (error) return `Error: ${error.message}`
  if (!data?.length) return `No se encontraron cotizaciones${estado ? ` con estado "${estado}"` : ''}.`

  const clienteIds = [...new Set(data.map(c => c.cliente_id).filter(Boolean))]
  const { data: terceros } = clienteIds.length
    ? await supabase.from('terceros').select('id, nombre').in('id', clienteIds)
    : { data: [] }
  const tercerosMap = new Map((terceros ?? []).map(t => [t.id, t.nombre]))

  let filtradas = data
  if (cliente) {
    const q = cliente.toLowerCase()
    filtradas = data.filter(c => {
      const nombre = c.cliente_id ? (tercerosMap.get(c.cliente_id) ?? '') : ''
      return nombre.toLowerCase().includes(q) || c.nombre_proyecto?.toLowerCase().includes(q)
    })
  }

  if (!filtradas.length) return `No se encontraron cotizaciones para el cliente "${cliente}".`

  const lineas = filtradas.map(c => {
    const clienteNombre = c.cliente_id ? (tercerosMap.get(c.cliente_id) ?? 'N/A') : 'N/A'
    const tipoBadge = c.tipo_cotizacion ? ` [${c.tipo_cotizacion}]` : ''
    return `• ${c.numero_cotizacion}${tipoBadge} | ${c.nombre_proyecto} | ${clienteNombre} | ${c.estado} | ${c.fecha_solicitud ?? ''}`
  })

  return `Cotizaciones${estado ? ` (${estado})` : ''} — ${filtradas.length} resultados:\n${lineas.join('\n')}`
}

async function verPedidos(estado?: string, proyecto?: string, limite: number = 10): Promise<string> {
  let query = supabase
    .from('pedidos')
    .select('numero_pedido, numero_cotizacion, nombre_proyecto, estado, fecha_pedido, comercial_solicita, valor_total')
    .order('created_at', { ascending: false })
    .limit(limite)

  if (estado)   query = query.eq('estado', estado)
  if (proyecto) query = query.ilike('nombre_proyecto', `%${proyecto}%`)

  const { data, error } = await query
  if (error) return `Error: ${error.message}`
  if (!data?.length) return `No se encontraron pedidos${estado ? ` con estado "${estado}"` : ''}.`

  const lineas = data.map(p => {
    const valor = p.valor_total ? ` | ${fmtCOP(p.valor_total)}` : ''
    return `• ${p.numero_pedido} | Cot: ${p.numero_cotizacion ?? 'N/A'} | ${p.nombre_proyecto} | ${p.estado ?? 'N/A'} | ${p.fecha_pedido ?? ''}${valor}`
  })

  return `Pedidos (${data.length}):\n${lineas.join('\n')}`
}

async function verProyectos(estado?: string, fase_crm?: string, cliente?: string, comercial?: string, limite: number = 15): Promise<string> {
  let query = supabase
    .from('proyectos')
    .select('codigo, nombre, estado, fase_crm, comercial, ciudad, fecha_inicio, fecha_fin, cliente_id')
    .order('codigo', { ascending: false })
    .limit(limite)

  if (estado)    query = query.eq('estado', estado)
  if (fase_crm)  query = query.eq('fase_crm', fase_crm)
  if (comercial) query = query.ilike('comercial', `%${comercial}%`)

  const { data, error } = await query
  if (error) return `Error: ${error.message}`
  if (!data?.length) return `No se encontraron proyectos${estado ? ` con estado "${estado}"` : ''}.`

  // Enriquecer con cliente
  const clienteIds = [...new Set(data.map(p => p.cliente_id).filter(Boolean))]
  const { data: terceros } = clienteIds.length
    ? await supabase.from('terceros').select('id, nombre').in('id', clienteIds)
    : { data: [] }
  const tercerosMap = new Map((terceros ?? []).map(t => [t.id, t.nombre]))

  let filtrados = data
  if (cliente) {
    const q = cliente.toLowerCase()
    filtrados = data.filter(p => {
      const nombre = p.cliente_id ? (tercerosMap.get(p.cliente_id) ?? '') : ''
      return nombre.toLowerCase().includes(q) || p.nombre?.toLowerCase().includes(q)
    })
  }

  if (!filtrados.length) return `No se encontraron proyectos para el cliente "${cliente}".`

  const lineas = filtrados.map(p => {
    const clienteNombre = p.cliente_id ? (tercerosMap.get(p.cliente_id) ?? 'N/A') : 'N/A'
    const ciudad = p.ciudad ? ` · ${p.ciudad}` : ''
    const fase   = p.fase_crm ? ` | ${p.fase_crm}` : ''
    const com    = p.comercial ? ` | ${p.comercial}` : ''
    return `• ${p.codigo} | ${p.nombre} | ${clienteNombre} | ${p.estado ?? 'N/A'}${fase}${com}${ciudad}`
  })

  return `Proyectos (${filtrados.length}):\n${lineas.join('\n')}`
}

async function verTerceros(query?: string, tipo_tercero?: string, ciudad?: string, comercial?: string, limite: number = 15): Promise<string> {
  let q = supabase
    .from('terceros')
    .select('id_tercero, nombre, tipo_tercero, tipo_cliente, ciudad, comercial, email, telefono, activo')
    .eq('activo', true)
    .order('nombre')
    .limit(limite)

  if (tipo_tercero) q = q.eq('tipo_tercero', tipo_tercero)
  if (ciudad)       q = q.ilike('ciudad', `%${ciudad}%`)
  if (comercial)    q = q.ilike('comercial', `%${comercial}%`)

  const { data, error } = await q
  if (error) return `Error: ${error.message}`
  if (!data?.length) return 'No se encontraron terceros con los filtros indicados.'

  let filtrados = data
  if (query) {
    const lq = query.toLowerCase()
    filtrados = data.filter(t =>
      t.nombre?.toLowerCase().includes(lq) || t.id_tercero?.toLowerCase().includes(lq)
    )
  }

  if (!filtrados.length) return `No se encontraron terceros para "${query}".`

  const lineas = filtrados.map(t => {
    const tipo   = t.tipo_tercero ? ` [${t.tipo_tercero}]` : ''
    const tipoC  = t.tipo_cliente ? ` · ${t.tipo_cliente}` : ''
    const ciudad = t.ciudad ? ` · ${t.ciudad}` : ''
    const com    = t.comercial ? ` · Com: ${t.comercial}` : ''
    return `• ${t.id_tercero} | ${t.nombre}${tipo}${tipoC}${ciudad}${com}`
  })

  return `Terceros (${filtrados.length}):\n${lineas.join('\n')}`
}

async function verCompras(referencia?: string, estado?: string, limite: number = 10): Promise<string> {
  let query = supabase
    .from('compras')
    .select('id_compra, referencia, descripcion, cantidad, precio_unitario, estado, fecha, proveedor, ubicacion_destino')
    .order('fecha', { ascending: false })
    .limit(limite)

  if (referencia) query = query.ilike('referencia', `%${referencia}%`)
  if (estado)     query = query.eq('estado', estado)

  const { data, error } = await query
  if (error) return `Error: ${error.message}`
  if (!data?.length) return `No se encontraron compras${referencia ? ` para "${referencia}"` : ''}.`

  const lineas = data.map(c => {
    const valor   = c.precio_unitario && c.cantidad ? ` | ${fmtCOP(c.precio_unitario * c.cantidad)}` : ''
    const prov    = c.proveedor ? ` | Prov: ${c.proveedor}` : ''
    const destino = c.ubicacion_destino ? ` → ${c.ubicacion_destino}` : ''
    return `• ${c.id_compra ?? ''} | ${c.referencia} | ${fmtNum(c.cantidad)} uds | ${c.estado ?? 'N/A'} | ${c.fecha ?? ''}${valor}${prov}${destino}`
  })

  return `Compras (${data.length}):\n${lineas.join('\n')}`
}

async function verMuestras(estado?: string, cliente?: string, limite: number = 10): Promise<string> {
  let query = supabase
    .from('muestras')
    .select('id, referencia, descripcion, cantidad, estado, fecha, cliente, proyecto, comercial')
    .order('fecha', { ascending: false })
    .limit(limite)

  if (estado)  query = query.eq('estado', estado)
  if (cliente) query = query.ilike('cliente', `%${cliente}%`)

  const { data, error } = await query
  if (error) return `Error: ${error.message}`
  if (!data?.length) return `No se encontraron muestras${estado ? ` con estado "${estado}"` : ''}.`

  const lineas = data.map(m => {
    const proy = m.proyecto ? ` | ${m.proyecto}` : ''
    const com  = m.comercial ? ` | ${m.comercial}` : ''
    return `• ${m.referencia} | ${fmtNum(m.cantidad)} uds | ${m.estado ?? 'N/A'} | ${m.cliente ?? 'N/A'} | ${m.fecha ?? ''}${proy}${com}`
  })

  return `Muestras (${data.length}):\n${lineas.join('\n')}`
}

async function verTransacciones(referencia?: string, tipo?: string, dias: number = 30, limite: number = 15): Promise<string> {
  const desde = new Date()
  desde.setDate(desde.getDate() - Math.min(dias, 90))

  let query = supabase
    .from('transacciones')
    .select('id_transaccion, referencia, tipo_movimiento, cantidad, bodega_origen, bodega_destino, fecha, usuario, observacion')
    .gte('fecha', desde.toISOString().slice(0, 10))
    .order('fecha', { ascending: false })
    .limit(limite)

  if (referencia) query = query.ilike('referencia', `%${referencia}%`)
  if (tipo)       query = query.eq('tipo_movimiento', tipo)

  const { data, error } = await query
  if (error) return `Error: ${error.message}`
  if (!data?.length) return `No se encontraron transacciones en los últimos ${dias} días.`

  const lineas = data.map(t => {
    const ubis = [t.bodega_origen, t.bodega_destino].filter(Boolean).join(' → ')
    const obs  = t.observacion ? ` · ${t.observacion}` : ''
    return `• ${t.fecha} | ${t.tipo_movimiento} | ${t.referencia} | ${fmtNum(t.cantidad)} uds${ubis ? ` | ${ubis}` : ''}${obs}`
  })

  return `Transacciones (${data.length}):\n${lineas.join('\n')}`
}

async function verSaldosCartera(
  cliente?: string,
  comercial?: string,
  soloPendientes: boolean = true,
  antiguedadMin?: number,
  limite: number = 15,
): Promise<string> {
  // 1. Cotizaciones aprobadas
  let query = supabase
    .from('cotizaciones')
    .select('id, numero_cotizacion, nombre_proyecto, comercial_solicita, fecha_aprobacion, cliente_id')
    .eq('estado', 'Aprobada')
    .order('fecha_aprobacion', { ascending: false })
    .limit(100) // traemos más para poder filtrar y calcular KPIs

  if (comercial) query = query.ilike('comercial_solicita', `%${comercial}%`)

  const { data: cots, error } = await query
  if (error) return `Error: ${error.message}`
  if (!cots?.length) return 'No se encontraron cotizaciones aprobadas en cartera.'

  // 2. Enriquecer con nombre de cliente
  const clienteIds = [...new Set(cots.map(c => c.cliente_id).filter(Boolean))]
  const { data: terceros } = clienteIds.length
    ? await supabase.from('terceros').select('id, nombre').in('id', clienteIds)
    : { data: [] }
  const tercerosMap = new Map((terceros ?? []).map(t => [t.id, t.nombre]))

  // Filtrar por nombre de cliente si se indicó
  let cotsFiltradas = cots
  if (cliente) {
    const q = cliente.toLowerCase()
    cotsFiltradas = cots.filter(c => {
      const nombre = c.cliente_id ? (tercerosMap.get(c.cliente_id) ?? '') : ''
      return nombre.toLowerCase().includes(q) || (c.nombre_proyecto ?? '').toLowerCase().includes(q)
    })
  }
  if (!cotsFiltradas.length) return `No se encontraron cotizaciones aprobadas para "${cliente}".`

  // 3. Totales desde líneas de detalle
  const ids = cotsFiltradas.map(c => c.id)
  const { data: lineas } = await supabase
    .from('cotizaciones_detalle')
    .select('cotizacion_id, valor_subtotal, cantidad, valor_costo, trm, factor_margen')
    .in('cotizacion_id', ids)

  const totalesMap: Record<string, number> = {}
  for (const l of lineas ?? []) {
    const valor = l.valor_subtotal != null
      ? Number(l.valor_subtotal)
      : (Number(l.valor_costo ?? 0) * Number(l.trm ?? 1) * Number(l.factor_margen ?? 1) * Number(l.cantidad ?? 1))
    totalesMap[l.cotizacion_id] = (totalesMap[l.cotizacion_id] ?? 0) + valor
  }

  // 4. Abonos registrados
  const { data: abonos } = await supabase
    .from('cotizaciones_abonos')
    .select('cotizacion_id, monto')
    .in('cotizacion_id', ids)

  const abonadoMap: Record<string, number> = {}
  for (const a of abonos ?? []) {
    abonadoMap[a.cotizacion_id] = (abonadoMap[a.cotizacion_id] ?? 0) + Number(a.monto)
  }

  // 5. Calcular saldos
  const hoy = new Date()
  const items = cotsFiltradas.map(c => {
    const subtotal   = totalesMap[c.id] ?? 0
    const total      = subtotal * 1.19   // + IVA 19%
    const abonado    = abonadoMap[c.id] ?? 0
    const saldo      = Math.max(total - abonado, 0)
    const pct        = total > 0 ? (abonado / total) * 100 : 0
    const fechaBase  = c.fecha_aprobacion ? new Date(c.fecha_aprobacion) : hoy
    const antiguedad = Math.floor((hoy.getTime() - fechaBase.getTime()) / (1000 * 60 * 60 * 24))
    return {
      ...c,
      clienteNombre: c.cliente_id ? (tercerosMap.get(c.cliente_id) ?? 'N/A') : 'N/A',
      total, abonado, saldo, pct, antiguedad,
    }
  })

  // Filtros adicionales
  let resultado = items
  if (soloPendientes)         resultado = resultado.filter(i => i.saldo > 0)
  if (antiguedadMin != null)  resultado = resultado.filter(i => i.antiguedad >= antiguedadMin)
  resultado = resultado.slice(0, limite)

  if (!resultado.length) return 'No se encontraron saldos pendientes con los filtros indicados.'

  // KPIs globales (sobre TODOS los items, sin cortar por limite)
  const allPendientes = items.filter(i => i.saldo > 0)
  const kpiCartera    = items.reduce((s, i) => s + i.total, 0)
  const kpiAbonado    = items.reduce((s, i) => s + i.abonado, 0)
  const kpiPendiente  = allPendientes.reduce((s, i) => s + i.saldo, 0)
  const kpiVencidos   = allPendientes.filter(i => i.antiguedad > 30).length

  let out = `💳 Cartera${cliente ? ` — ${cliente}` : ''}${comercial ? ` | Comercial: ${comercial}` : ''}\n`
  out += `\nKPIs:\n`
  out += `• Total facturado: ${fmtCOP(kpiCartera)}\n`
  out += `• Total abonado:   ${fmtCOP(kpiAbonado)}\n`
  out += `• Saldo pendiente: ${fmtCOP(kpiPendiente)}\n`
  if (kpiVencidos > 0) out += `• ⚠️ Con más de 30 días: ${kpiVencidos} cotización(es)\n`

  out += `\nDetalle (${resultado.length} registros):\n`
  for (const i of resultado) {
    const alertaVenc = i.antiguedad > 30 ? ' ⚠️' : ''
    const alertaSaldo = i.saldo === 0 ? ' ✅' : ''
    out += `• ${i.numero_cotizacion} | ${i.clienteNombre} | ${i.nombre_proyecto}\n`
    out += `  Total: ${fmtCOP(i.total)} | Abonado: ${fmtCOP(i.abonado)} | **Saldo: ${fmtCOP(i.saldo)}**${alertaSaldo}\n`
    out += `  Aprobada: ${i.fecha_aprobacion ?? 'N/A'} | Antigüedad: ${i.antiguedad} días${alertaVenc} | ${Math.round(i.pct)}% pagado\n`
  }

  return out.trim()
}

async function verDetalleCotizacion(numeroCotizacion: string): Promise<string> {
  // 1. Cabecera de la cotización
  const { data: cots, error } = await supabase
    .from('cotizaciones')
    .select('id, numero_cotizacion, nombre_proyecto, comercial_solicita, estado, tipo_cotizacion, fecha_solicitud, fecha_aprobacion, cliente_id, aceptacion_condiciones')
    .ilike('numero_cotizacion', numeroCotizacion)
    .limit(1)

  if (error) return `Error: ${error.message}`
  if (!cots?.length) return `Cotización "${numeroCotizacion}" no encontrada.`

  const cot = cots[0]

  // 2. Nombre del cliente
  const { data: clienteData } = cot.cliente_id
    ? await supabase.from('terceros').select('nombre').eq('id', cot.cliente_id).single()
    : { data: null }
  const clienteNombre = clienteData?.nombre ?? 'Sin cliente'

  // 3. Líneas de detalle
  const { data: lineas } = await supabase
    .from('cotizaciones_detalle')
    .select('referencia, descripcion, cantidad, unidad, precio_unitario, descuento_pct, valor_subtotal, valor_costo, trm, factor_margen')
    .eq('cotizacion_id', cot.id)
    .order('created_at', { ascending: true })

  let subtotal = 0
  const lineasTexto: string[] = []
  for (const l of lineas ?? []) {
    const valorLinea = l.valor_subtotal != null
      ? Number(l.valor_subtotal)
      : (Number(l.valor_costo ?? 0) * Number(l.trm ?? 1) * Number(l.factor_margen ?? 1) * Number(l.cantidad ?? 1))
    subtotal += valorLinea
    const desc = l.descuento_pct ? ` (-${l.descuento_pct}%)` : ''
    const precioU = l.precio_unitario ? ` · ${fmtCOP(l.precio_unitario)} c/u` : ''
    lineasTexto.push(
      `  • ${l.referencia ?? 'N/A'} | ${l.descripcion ?? ''} | ${fmtNum(l.cantidad)} ${l.unidad ?? 'UND'}${precioU}${desc} → ${fmtCOP(valorLinea)}`
    )
  }

  const iva   = subtotal * 0.19
  const total = subtotal + iva

  // 4. Abonos
  const { data: abonos } = await supabase
    .from('cotizaciones_abonos')
    .select('monto, concepto, created_at')
    .eq('cotizacion_id', cot.id)
    .order('created_at', { ascending: true })

  const totalAbonado = (abonos ?? []).reduce((s, a) => s + Number(a.monto), 0)
  const saldo        = Math.max(total - totalAbonado, 0)

  let out = `📄 Cotización ${cot.numero_cotizacion}\n`
  out += `Tipo: ${cot.tipo_cotizacion ?? 'N/A'} | Estado: ${cot.estado}\n`
  out += `Cliente: ${clienteNombre}\n`
  out += `Proyecto: ${cot.nombre_proyecto}\n`
  out += `Comercial: ${cot.comercial_solicita ?? 'N/A'}\n`
  out += `Fecha solicitud: ${cot.fecha_solicitud ?? 'N/A'} | Aprobación: ${cot.fecha_aprobacion ?? 'N/A'}\n`

  if (lineasTexto.length) {
    out += `\nLíneas (${lineasTexto.length}):\n`
    out += lineasTexto.join('\n') + '\n'
  } else {
    out += '\nSin líneas de detalle registradas.\n'
  }

  out += `\nSubtotal: ${fmtCOP(subtotal)}\n`
  out += `IVA (19%): ${fmtCOP(iva)}\n`
  out += `**Total: ${fmtCOP(total)}**\n`

  if (abonos?.length) {
    out += `\nAbonos recibidos:\n`
    for (const a of abonos) {
      out += `  • ${a.created_at?.slice(0, 10) ?? ''} | ${fmtCOP(Number(a.monto))} | ${a.concepto ?? ''}\n`
    }
  }

  out += `\nTotal abonado: ${fmtCOP(totalAbonado)}\n`
  out += saldo > 0
    ? `⚠️ Saldo pendiente: ${fmtCOP(saldo)}\n`
    : `✅ Cotización pagada en su totalidad.\n`

  return out.trim()
}

// ─── Dispatcher ───────────────────────────────────────────────────────────────
async function ejecutarHerramienta(name: string, input: Record<string, unknown>): Promise<string> {
  try {
    switch (name) {
      case 'buscar_producto':    return await buscarProducto(input.query as string)
      case 'consultar_stock':    return await consultarStock(input.referencia as string)
      case 'listar_stock_bajo':  return await listarStockBajo(input.limite as number | undefined)
      case 'ver_movimientos':    return await verMovimientos(input.referencia as string, input.dias as number | undefined)
      case 'ver_reservas':       return await verReservas(input.referencia as string | undefined)
      case 'resumen_inventario': return await resumenInventario()
      case 'ver_ubicaciones':    return await verUbicaciones(input.solo_activas as boolean | undefined)
      case 'ver_cotizaciones':   return await verCotizaciones(input.estado as string | undefined, input.tipo as string | undefined, input.cliente as string | undefined, input.limite as number | undefined)
      case 'ver_pedidos':        return await verPedidos(input.estado as string | undefined, input.proyecto as string | undefined, input.limite as number | undefined)
      case 'ver_proyectos':      return await verProyectos(input.estado as string | undefined, input.fase_crm as string | undefined, input.cliente as string | undefined, input.comercial as string | undefined, input.limite as number | undefined)
      case 'ver_terceros':       return await verTerceros(input.query as string | undefined, input.tipo_tercero as string | undefined, input.ciudad as string | undefined, input.comercial as string | undefined, input.limite as number | undefined)
      case 'ver_compras':        return await verCompras(input.referencia as string | undefined, input.estado as string | undefined, input.limite as number | undefined)
      case 'ver_muestras':       return await verMuestras(input.estado as string | undefined, input.cliente as string | undefined, input.limite as number | undefined)
      case 'ver_transacciones':    return await verTransacciones(input.referencia as string | undefined, input.tipo as string | undefined, input.dias as number | undefined, input.limite as number | undefined)
      case 'ver_saldos_cartera':   return await verSaldosCartera(input.cliente as string | undefined, input.comercial as string | undefined, input.solo_pendientes as boolean | undefined, input.antiguedad_min as number | undefined, input.limite as number | undefined)
      case 'ver_detalle_cotizacion': return await verDetalleCotizacion(input.numero_cotizacion as string)
      default: return `Herramienta desconocida: ${name}`
    }
  } catch (err) {
    return `Error ejecutando ${name}: ${err instanceof Error ? err.message : 'error desconocido'}`
  }
}

// ─── Handler POST ─────────────────────────────────────────────────────────────
export async function POST(req: Request) {
  try {
    if (!process.env.ANTHROPIC_API_KEY) {
      return NextResponse.json(
        { error: 'ANTHROPIC_API_KEY no configurada. Agrégala en .env.local' },
        { status: 500 }
      )
    }

    const { messages } = (await req.json()) as { messages: Anthropic.MessageParam[] }
    if (!messages?.length) return NextResponse.json({ error: 'messages es requerido' }, { status: 400 })

    let currentMessages: Anthropic.MessageParam[] = [...messages]
    const toolsUsed: string[] = []
    let lastResponse: Anthropic.Message | null = null

    for (let i = 0; i < 8; i++) {
      const response = await anthropic.messages.create({
        model:      'claude-opus-4-6',
        max_tokens: 4096,
        thinking:   { type: 'adaptive' },
        system:     SYSTEM,
        tools:      TOOLS,
        messages:   currentMessages,
      })

      lastResponse = response
      if (response.stop_reason === 'end_turn') break

      if (response.stop_reason === 'tool_use') {
        currentMessages.push({ role: 'assistant', content: response.content })

        const toolResults: Anthropic.ToolResultBlockParam[] = []
        for (const block of response.content) {
          if (block.type === 'tool_use') {
            toolsUsed.push(block.name)
            const result = await ejecutarHerramienta(block.name, block.input as Record<string, unknown>)
            toolResults.push({ type: 'tool_result', tool_use_id: block.id, content: result })
          }
        }
        currentMessages.push({ role: 'user', content: toolResults })
      } else {
        break
      }
    }

    const replyText = (lastResponse?.content ?? [])
      .filter((b): b is Anthropic.TextBlock => b.type === 'text')
      .map(b => b.text)
      .join('\n')
      .trim()

    return NextResponse.json({ reply: replyText, toolsUsed })
  } catch (err) {
    console.error('[Chat API] Error:', err)
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Error desconocido' }, { status: 500 })
  }
}
