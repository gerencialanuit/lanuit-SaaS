import { supabase } from '@/lib/supabase'
import SaldosCliente from '@/components/SaldosCliente'
export const revalidate = 30

export default async function SaldosPage() {
  // Cotizaciones con saldo activo — sin join relacional para evitar PGRST200
  const { data: cotizaciones } = await supabase
    .from('cotizaciones')
    .select('id, numero_cotizacion, nombre_proyecto, comercial_solicita, estado, fecha_aprobacion, abono, descuento_pct, cliente_id, created_at, factura_id')
    .in('estado', ['Convertida FSM'])
    .order('created_at', { ascending: false })

  const ids = (cotizaciones ?? []).map(c => c.id)

  // ── Nombres de clientes — join manual para evitar PGRST200 ──
  const clienteIds = [...new Set(
    (cotizaciones ?? []).map(c => c.cliente_id).filter((id): id is string => !!id)
  )]
  let terceroMap: Record<string, string> = {}
  if (clienteIds.length > 0) {
    const { data: terceros } = await supabase
      .from('terceros')
      .select('id, nombre')
      .in('id', clienteIds)
    ;(terceros ?? []).forEach(t => { terceroMap[t.id] = t.nombre })
  }

  // ── Totales por cotización (subtotal bruto de líneas) ──
  let totalesMap: Record<string, number> = {}
  if (ids.length > 0) {
    const { data: lineas } = await supabase
      .from('cotizaciones_detalle')
      .select('cotizacion_id, valor_subtotal, cantidad, precio_unitario, descuento_pct')
      .in('cotizacion_id', ids)

    ;(lineas ?? []).forEach(l => {
      const valor = l.valor_subtotal != null
        ? Number(l.valor_subtotal)
        : Number(l.cantidad ?? 1) * Number(l.precio_unitario ?? 0) * (1 - Number(l.descuento_pct ?? 0) / 100)
      totalesMap[l.cotizacion_id] = (totalesMap[l.cotizacion_id] ?? 0) + valor
    })
  }

  // ── Historial de abonos por cotización ──
  let abonosMap: Record<string, { id: string; monto: number; concepto: string; created_at: string; comprobante_urls: string[] | null }[]> = {}
  if (ids.length > 0) {
    const { data: abonos } = await supabase
      .from('cotizaciones_abonos')
      .select('id, cotizacion_id, monto, concepto, created_at, comprobante_urls')
      .in('cotizacion_id', ids)
      .order('created_at', { ascending: true })

    ;(abonos ?? []).forEach(a => {
      if (!abonosMap[a.cotizacion_id]) abonosMap[a.cotizacion_id] = []
      abonosMap[a.cotizacion_id].push({
        ...a,
        comprobante_urls: a.comprobante_urls ?? null,
      })
    })
  }

  // ── Construir datos enriquecidos ──
  const hoy = new Date()
  const cotizacionesEnriquecidas = (cotizaciones ?? []).map(c => {
    const subtotalBruto  = totalesMap[c.id] ?? 0
    const descPct        = Math.min(Math.max(Number(c.descuento_pct ?? 0), 0), 100)
    const subtotal       = subtotalBruto * (1 - descPct / 100)
    const iva            = subtotal * 0.19
    const total          = subtotal + iva
    const abonos         = abonosMap[c.id] ?? []
    const abonado        = abonos.reduce((s, a) => s + Number(a.monto), 0)
    const saldo          = Math.max(total - abonado, 0)

    const ultimoAbono      = abonos.length > 0 ? abonos[abonos.length - 1] : null
    const fechaUltimoAbono = ultimoAbono?.created_at ?? null

    const fechaBase      = c.fecha_aprobacion ? new Date(c.fecha_aprobacion) : new Date(c.created_at)
    const antiguedadDias = Math.floor((hoy.getTime() - fechaBase.getTime()) / (1000 * 60 * 60 * 24))

    return {
      id:                  c.id,
      numero_cotizacion:   c.numero_cotizacion,
      nombre_proyecto:     c.nombre_proyecto,
      comercial_solicita:  c.comercial_solicita,
      estado:              c.estado,
      fecha_aprobacion:    c.fecha_aprobacion,
      cliente_id:          c.cliente_id,
      cliente_nombre:      c.cliente_id ? (terceroMap[c.cliente_id] ?? 'Sin cliente') : 'Sin cliente',
      subtotal,
      iva,
      total,
      abonado,
      saldo,
      porcentaje_abonado:  total > 0 ? (abonado / total) * 100 : 0,
      abonos,
      fecha_ultimo_abono:  fechaUltimoAbono,
      antiguedad_dias:     antiguedadDias,
      factura_id:          (c as any).factura_id ?? null,
    }
  })

  // KPIs globales
  const totalSubtotal  = cotizacionesEnriquecidas.reduce((s, c) => s + c.subtotal, 0)
  const totalCartera   = cotizacionesEnriquecidas.reduce((s, c) => s + c.total, 0)
  const totalAbonado   = cotizacionesEnriquecidas.reduce((s, c) => s + c.abonado, 0)
  const totalPendiente = cotizacionesEnriquecidas.reduce((s, c) => s + c.saldo, 0)
  const cotsPendientes = cotizacionesEnriquecidas.filter(c => c.saldo > 0).length

  return (
    <SaldosCliente
      cotizaciones={cotizacionesEnriquecidas}
      totalSubtotal={totalSubtotal}
      totalCartera={totalCartera}
      totalAbonado={totalAbonado}
      totalPendiente={totalPendiente}
      cotsPendientes={cotsPendientes}
    />
  )
}
