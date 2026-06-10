import { supabase } from '@/lib/supabase'
import AprobacionFinancieraTabla, { type CotizacionFinanciera } from '@/components/AprobacionFinancieraTabla'
export const revalidate = 0   // siempre fresco — datos sensibles de tesorería

export default async function AprobacionFinancieraPage() {

  // 1. Cotizaciones en estado "Por Aprobar Financiera"
  const { data: cotsRaw } = await supabase
    .from('cotizaciones')
    .select('id, numero_cotizacion, tipo_cotizacion, nombre_proyecto, comercial_solicita, abono, descuento_pct, cliente_id, cliente:terceros(id, nombre)')
    .eq('estado', 'Por Aprobar Financiera')
    .order('created_at', { ascending: true })

  const cots = cotsRaw ?? []

  // 2. Subtotales desde líneas de detalle
  const ids = cots.map(c => c.id)
  let subtotalesMap: Record<string, number> = {}

  if (ids.length > 0) {
    const { data: lineas } = await supabase
      .from('cotizaciones_detalle')
      .select('cotizacion_id, valor_subtotal, cantidad, valor_costo, trm, factor_margen')
      .in('cotizacion_id', ids)

    ;(lineas ?? []).forEach(l => {
      const valor = l.valor_subtotal != null
        ? Number(l.valor_subtotal)
        : (Number(l.valor_costo ?? 0) * Number(l.trm ?? 1) * Number(l.factor_margen ?? 1) * Number(l.cantidad ?? 1))
      subtotalesMap[l.cotizacion_id] = (subtotalesMap[l.cotizacion_id] ?? 0) + valor
    })
  }

  // 3. Abono más reciente por cotización (con comprobantes y fecha)
  let abonosMap: Record<string, { monto: number; fecha: string; comprobante_urls: string[] | null }> = {}

  if (ids.length > 0) {
    const { data: abonos } = await supabase
      .from('cotizaciones_abonos')
      .select('cotizacion_id, monto, created_at, comprobante_urls')
      .in('cotizacion_id', ids)
      .order('created_at', { ascending: false })

    // Solo conservamos el más reciente por cotización
    ;(abonos ?? []).forEach(a => {
      if (!abonosMap[a.cotizacion_id]) {
        abonosMap[a.cotizacion_id] = {
          monto:            Number(a.monto),
          fecha:            a.created_at,
          comprobante_urls: a.comprobante_urls ?? null,
        }
      }
    })
  }

  // 4. Construir filas enriquecidas
  const cotizaciones: CotizacionFinanciera[] = cots.map(c => {
    const abono = abonosMap[c.id]
    return {
      id:                 c.id,
      numero_cotizacion:  c.numero_cotizacion,
      tipo_cotizacion:    c.tipo_cotizacion ?? null,
      nombre_proyecto:    c.nombre_proyecto ?? null,
      cliente_nombre:     (c.cliente as any)?.nombre ?? 'Sin cliente',
      comercial_solicita: c.comercial_solicita ?? null,
      subtotal:           (subtotalesMap[c.id] ?? 0) * (1 - Math.min(Math.max(Number(c.descuento_pct ?? 0), 0), 100) / 100),
      abono:              abono?.monto ?? c.abono ?? 0,
      fecha_abono:        abono?.fecha ?? null,
      comprobante_urls:   abono?.comprobante_urls ?? null,
    }
  })

  return <AprobacionFinancieraTabla cotizaciones={cotizaciones} />
}
