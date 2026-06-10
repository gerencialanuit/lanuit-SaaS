import { supabase } from '@/lib/supabase'
import { notFound } from 'next/navigation'
import Link from 'next/link'

export const revalidate = 30

const URGENCIA_STYLES: Record<string, string> = {
  VENCIDO:    'bg-red-900/40 text-red-300 border border-red-500/40',
  URGENTE:    'bg-red-500/20 text-red-400 border border-red-500/30',
  'PRÓXIMO':  'bg-yellow-500/20 text-yellow-400 border border-yellow-500/30',
  'STOCK BAJO':'bg-orange-500/20 text-orange-400 border border-orange-500/30',
  NORMAL:     'bg-zinc-800 text-zinc-400 border border-zinc-700',
}

function fmtFecha(d: string | null) {
  if (!d) return '—'
  const [y, m, day] = d.split('-')
  return `${day}/${m}/${y}`
}

function diasDesdeHoy(fecha: string): number {
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0)
  const f = new Date(fecha)
  return Math.floor((f.getTime() - hoy.getTime()) / 86400000)
}

export default async function ComprasDetallePage({
  params,
}: {
  params: Promise<{ referencia: string }>
}) {
  const { referencia } = await params
  const ref = decodeURIComponent(referencia)

  // Producto
  const { data: prod } = await supabase
    .from('productos')
    .select('*')
    .eq('referencia', ref)
    .single()

  if (!prod) return notFound()

  // Inventario
  const { data: inv } = await supabase
    .from('inventario_resumen')
    .select('cantidad_total, cantidad_reservada, cantidad_disponible')
    .eq('referencia', ref)
    .single()

  // Pedidos activos que solicitan esta referencia
  const { data: lineas } = await supabase
    .from('pedidos_detalle')
    .select('cantidad, pedido_id, lineal, observaciones')
    .eq('referencia', ref)

  const pedidoIds = [...new Set((lineas ?? []).map((l: any) => l.pedido_id))]

  let pedidos: any[] = []
  if (pedidoIds.length > 0) {
    const { data } = await supabase
      .from('pedidos')
      .select('id, numero_fsm, nombre_proyecto, comercial_solicita, fecha_solicitud, fecha_entrega, estado')
      .in('id', pedidoIds)
      .in('estado', ['Pendiente', 'En proceso'])
    pedidos = data ?? []
  }

  // Cruzar pedidos con sus líneas
  const pedidoMap: Record<string, any> = {}
  pedidos.forEach(p => { pedidoMap[p.id] = p })

  const lineasActivas = (lineas ?? []).filter((l: any) => pedidoMap[l.pedido_id])

  const stockDisp    = Number(inv?.cantidad_disponible ?? 0)
  const demandaTotal = lineasActivas.reduce((sum: number, l: any) => sum + Number(l.cantidad), 0)
  const brecha       = Math.max(0, demandaTotal - stockDisp)
  const moq          = Number(prod.moq ?? 1)
  const stockSeg     = Number(prod.stock_seguridad ?? 0)
  const cantSugerida = Math.max(brecha + stockSeg, moq)
  const leadTime     = Number(prod.lead_time_dias ?? 0)

  // Fecha de entrega más próxima — solo fechas futuras
  const hoyStr = new Date().toISOString().split('T')[0]
  const fechas = pedidos
    .map(p => p.fecha_entrega)
    .filter((f: any) => f && f >= hoyStr)
    .sort()
  const fechaEntregaMin = fechas[0] ?? null

  let fechaLimiteOC: string | null = null
  if (fechaEntregaMin && leadTime > 0) {
    const f = new Date(fechaEntregaMin)
    f.setDate(f.getDate() - leadTime)
    fechaLimiteOC = f.toISOString().split('T')[0]
  }

  const hoy = new Date(); hoy.setHours(0, 0, 0, 0)
  let urgencia = 'NORMAL'
  if (fechaLimiteOC) {
    const dias = diasDesdeHoy(fechaLimiteOC)
    if (dias < 0) urgencia = 'VENCIDO'
    else if (dias <= 7) urgencia = 'URGENTE'
    else if (dias <= 30) urgencia = 'PRÓXIMO'
  } else if (prod.stock_min !== null && stockDisp <= Number(prod.stock_min)) {
    urgencia = 'STOCK BAJO'
  }

  return (
    <div className="space-y-6 max-w-5xl">

      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-sm text-zinc-500">
        <Link href="/compras" className="hover:text-amber-400 transition-colors">← Compras</Link>
        <span>/</span>
        <span className="text-white font-mono">{ref}</span>
      </div>

      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white font-mono">{prod.referencia}</h1>
          <p className="text-zinc-300 mt-0.5">{prod.descripcion ?? '—'}</p>
          {prod.marca && <p className="text-zinc-500 text-sm mt-0.5">Proveedor / Marca: <span className="text-zinc-300">{prod.marca}</span></p>}
        </div>
        <span className={`px-3 py-1.5 rounded-lg text-sm font-semibold shrink-0 ${URGENCIA_STYLES[urgencia] ?? URGENCIA_STYLES.NORMAL}`}>
          {urgencia}
        </span>
      </div>

      {/* ── KPIs de la necesidad ─────────────────────────────────────────── */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: 'Stock disponible', value: stockDisp.toLocaleString(),    color: stockDisp > 0 ? 'text-green-400' : 'text-red-400' },
          { label: 'Demanda FSM activa', value: demandaTotal.toLocaleString(), color: 'text-amber-400' },
          { label: 'Brecha a cubrir',   value: brecha.toLocaleString(),       color: brecha > 0 ? 'text-red-400' : 'text-green-400' },
          { label: 'Cantidad sugerida', value: cantSugerida.toLocaleString(), color: 'text-white' },
        ].map(k => (
          <div key={k.label} className="bg-zinc-950 border border-zinc-800 rounded-xl p-4 text-center">
            <p className={`text-2xl font-bold ${k.color}`}>{k.value}</p>
            <p className="text-zinc-500 text-xs mt-1">{k.label}</p>
          </div>
        ))}
      </div>

      {/* ── Timeline OC ─────────────────────────────────────────────────── */}
      {fechaLimiteOC && fechaEntregaMin && (
        <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-white mb-4">⏱ Ventana para colocar la orden</h2>
          <div className="flex items-center gap-2">

            {/* Hoy */}
            <div className="text-center">
              <div className="w-10 h-10 rounded-full bg-zinc-800 border-2 border-zinc-600 flex items-center justify-center text-xs text-zinc-400 mx-auto">HOY</div>
              <p className="text-xs text-zinc-500 mt-1">{fmtFecha(hoy.toISOString().split('T')[0])}</p>
            </div>

            {/* Línea */}
            <div className="flex-1 h-0.5 bg-zinc-700 relative">
              <div className={`absolute inset-0 ${diasDesdeHoy(fechaLimiteOC) < 0 ? 'bg-red-500' : 'bg-amber-500'}`} style={{ width: '50%' }} />
            </div>

            {/* Fecha límite OC */}
            <div className="text-center">
              <div className={`w-10 h-10 rounded-full border-2 flex items-center justify-center text-xs font-bold mx-auto ${
                diasDesdeHoy(fechaLimiteOC) < 0 ? 'bg-red-500/20 border-red-500 text-red-400' :
                diasDesdeHoy(fechaLimiteOC) <= 7 ? 'bg-amber-500/30 border-amber-500 text-amber-400' :
                'bg-amber-500/10 border-amber-500/50 text-amber-400'
              }`}>OC</div>
              <p className="text-xs text-amber-400 font-medium mt-1">{fmtFecha(fechaLimiteOC)}</p>
              <p className="text-xs text-zinc-500">
                {diasDesdeHoy(fechaLimiteOC) < 0
                  ? `Venció hace ${Math.abs(diasDesdeHoy(fechaLimiteOC))} días`
                  : `En ${diasDesdeHoy(fechaLimiteOC)} días`}
              </p>
            </div>

            {/* Línea */}
            <div className="flex-1 h-0.5 bg-zinc-700" />

            {/* Fecha entrega */}
            <div className="text-center">
              <div className="w-10 h-10 rounded-full bg-blue-500/20 border-2 border-blue-500/50 flex items-center justify-center text-xs text-blue-400 mx-auto">ENT</div>
              <p className="text-xs text-blue-400 mt-1">{fmtFecha(fechaEntregaMin)}</p>
              <p className="text-xs text-zinc-500">Lead time: {leadTime}d</p>
            </div>
          </div>
          <p className="text-xs text-zinc-500 mt-4">
            💡 Para cumplir la entrega del <strong className="text-zinc-300">{fmtFecha(fechaEntregaMin)}</strong>,
            la orden de compra debe colocarse antes del <strong className="text-amber-400">{fmtFecha(fechaLimiteOC)}</strong>
            {' '}(lead time: {leadTime} días).
          </p>
        </div>
      )}

      <div className="grid grid-cols-2 gap-5">

        {/* ── Origen de la necesidad (FSMs) ──────────────────────────────── */}
        <div className="bg-zinc-950 border border-zinc-800 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-zinc-800">
            <h2 className="text-sm font-semibold text-white">Origen de la necesidad</h2>
            <p className="text-xs text-zinc-500 mt-0.5">{lineasActivas.length} FSM(s) activos solicitando esta referencia</p>
          </div>
          {lineasActivas.length === 0 ? (
            <div className="px-5 py-8 text-center text-zinc-600 text-sm">
              Sin pedidos FSM activos — necesidad por stock mínimo
            </div>
          ) : (
            <table className="w-full text-xs">
              <thead>
                <tr className="text-zinc-500 uppercase border-b border-zinc-800">
                  <th className="text-left px-4 py-2">FSM</th>
                  <th className="text-left px-4 py-2">Proyecto</th>
                  <th className="text-left px-4 py-2">Comercial</th>
                  <th className="text-center px-4 py-2">Cantidad</th>
                  <th className="text-center px-4 py-2">F. Entrega</th>
                  <th className="text-center px-4 py-2">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800">
                {lineasActivas.map((l: any, i: number) => {
                  const pedido = pedidoMap[l.pedido_id]
                  if (!pedido) return null
                  return (
                    <tr key={i} className="hover:bg-zinc-900/50">
                      <td className="px-4 py-2">
                        <Link href={`/ventas/pedidos/${pedido.id}`}
                          className="font-mono text-amber-400 hover:underline">{pedido.numero_fsm}</Link>
                      </td>
                      <td className="px-4 py-2 text-zinc-300">{pedido.nombre_proyecto}</td>
                      <td className="px-4 py-2 text-zinc-400">{pedido.comercial_solicita}</td>
                      <td className="px-4 py-2 text-center text-white font-semibold">{Number(l.cantidad).toLocaleString()}</td>
                      <td className="px-4 py-2 text-center text-blue-400">{fmtFecha(pedido.fecha_entrega)}</td>
                      <td className="px-4 py-2 text-center">
                        <span className={`px-1.5 py-0.5 rounded-full text-xs ${
                          pedido.estado === 'Pendiente' ? 'bg-yellow-500/20 text-yellow-400' :
                          pedido.estado === 'En proceso' ? 'bg-blue-500/20 text-blue-400' :
                          'bg-zinc-800 text-zinc-400'
                        }`}>{pedido.estado}</span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* ── Modelo de inventario ───────────────────────────────────────── */}
        <div className="space-y-4">
          <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-5">
            <h2 className="text-sm font-semibold text-white mb-4">Modelo de inventario</h2>
            <div className="space-y-3">
              {[
                { label: 'Stock total',      value: Number(inv?.cantidad_total ?? 0),       color: 'text-white' },
                { label: 'Stock reservado',  value: Number(inv?.cantidad_reservada ?? 0),   color: 'text-yellow-400' },
                { label: 'Stock disponible', value: stockDisp,                               color: stockDisp > 0 ? 'text-green-400' : 'text-red-400' },
                { label: 'Stock mínimo',     value: prod.stock_min ?? '—',                  color: 'text-zinc-400' },
                { label: 'Stock seguridad',  value: prod.stock_seguridad ?? '—',            color: 'text-zinc-400' },
                { label: 'Stock máximo',     value: prod.stock_max ?? '—',                  color: 'text-zinc-400' },
              ].map(r => (
                <div key={r.label} className="flex justify-between items-center text-sm border-b border-zinc-800/50 pb-2 last:border-0">
                  <span className="text-zinc-500">{r.label}</span>
                  <span className={`font-semibold ${r.color}`}>{typeof r.value === 'number' ? r.value.toLocaleString() : r.value}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-5">
            <h2 className="text-sm font-semibold text-white mb-4">Datos de abastecimiento</h2>
            <div className="space-y-3">
              {[
                { label: 'Lead time',          value: prod.lead_time_dias ? `${prod.lead_time_dias} días` : '—' },
                { label: 'MOQ',                value: prod.moq ?? '—' },
                { label: 'Tipo abastecimiento',value: prod.tipo_abastecimiento ?? '—' },
                { label: 'País de origen',     value: prod.pais_origen ?? '—' },
                { label: 'Costo unitario',     value: prod.costo_unitario ? `$${Number(prod.costo_unitario).toLocaleString()} ${prod.moneda ?? ''}` : '—' },
                { label: 'Costo estimado OC',  value: prod.costo_unitario ? `$${(Number(prod.costo_unitario) * cantSugerida).toLocaleString()} ${prod.moneda ?? ''}` : '—' },
              ].map(r => (
                <div key={r.label} className="flex justify-between items-center text-sm border-b border-zinc-800/50 pb-2 last:border-0">
                  <span className="text-zinc-500">{r.label}</span>
                  <span className="text-white font-medium">{r.value}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
