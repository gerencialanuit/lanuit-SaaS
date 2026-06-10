import { supabase } from '@/lib/supabase'
import CotizacionesTabla from '@/components/CotizacionesTabla'
import NuevaCotizacionBtn from '@/components/NuevaCotizacionBtn'
export const revalidate = 30

export default async function CotizacionesPage() {
  const { data: terceros } = await supabase
    .from('terceros')
    .select('id, nombre')
    .eq('activo', true)
    .order('nombre')

  const { data: cotizaciones } = await supabase
    .from('cotizaciones')
    .select('id, numero_cotizacion, version, cotizacion_raiz_id, nombre_proyecto, comercial_solicita, estado, fecha_solicitud, fecha_vigencia, created_at, abono, descuento_pct, tipo_cotizacion, cotizacion_origen_id, fsm_asociado_id, cliente:terceros(nombre)')
    .order('created_at', { ascending: false })

  // Totales por cotización — usa valor_subtotal pre-calculado, fallback al cálculo manual
  const ids = (cotizaciones ?? []).map(c => c.id)
  let totalesMap: Record<string, number> = {}

  if (ids.length > 0) {
    const { data: lineas } = await supabase
      .from('cotizaciones_detalle')
      .select('cotizacion_id, valor_subtotal, cantidad, precio_unitario, descuento_pct')
      .in('cotizacion_id', ids)

    ;(lineas ?? []).forEach(l => {
      const valor = l.valor_subtotal != null
        ? Number(l.valor_subtotal)
        : l.cantidad * (l.precio_unitario ?? 0) * (1 - (l.descuento_pct ?? 0) / 100)
      totalesMap[l.cotizacion_id] = (totalesMap[l.cotizacion_id] ?? 0) + valor
    })
  }

  // Mapa de estado abastecimiento por cotización (desde pedidos FSM)
  const fsmIds = [...new Set(
    (cotizaciones ?? [])
      .map(c => c.fsm_asociado_id)
      .filter((id): id is string => !!id)
  )]

  let estadoAbastMap: Record<string, string> = {}

  if (fsmIds.length > 0) {
    const { data: pedidos } = await supabase
      .from('pedidos')
      .select('id, estado_abastecimiento')
      .in('id', fsmIds)

    ;(pedidos ?? []).forEach(p => {
      estadoAbastMap[p.id] = p.estado_abastecimiento ?? 'Sin revisar'
    })
  }

  // Mapa de cotizaciones origen (para instalación/reparaciones vinculadas)
  const origenIds = [...new Set(
    (cotizaciones ?? [])
      .map(c => c.cotizacion_origen_id)
      .filter((id): id is string => !!id)
  )]

  let origenesMap: Record<string, { numero_cotizacion: string; nombre_proyecto: string; id: string }> = {}

  if (origenIds.length > 0) {
    const { data: origenes } = await supabase
      .from('cotizaciones')
      .select('id, numero_cotizacion, nombre_proyecto')
      .in('id', origenIds)

    ;(origenes ?? []).forEach(o => {
      origenesMap[o.id] = { id: o.id, numero_cotizacion: o.numero_cotizacion, nombre_proyecto: o.nombre_proyecto }
    })
  }

  const cotizacionesConTotal = (cotizaciones ?? []).map(c => {
    const subtotalBruto  = totalesMap[c.id] ?? 0
    const descPct        = Math.min(Math.max(Number(c.descuento_pct ?? 0), 0), 100)
    const descuentoValor = subtotalBruto * (descPct / 100)       // descuento en $
    const subtotalNeto   = subtotalBruto - descuentoValor        // base imponible
    const ivaValor       = subtotalNeto * 0.19                   // IVA 19%
    const totalConIva    = subtotalNeto + ivaValor                // total final
    return {
      ...c,
      subtotalBruto,   // sumatoria de líneas antes de descuento
      descuentoValor,  // descuento en dinero
      subtotalNeto,    // después de descuento, sin IVA
      ivaValor,        // IVA sobre base imponible
      total: totalConIva,
      abono: Number(c.abono ?? 0),
    }
  })

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Cotizaciones</h1>
          <p className="text-zinc-500 text-sm mt-0.5">{cotizaciones?.length ?? 0} cotizaciones registradas</p>
        </div>
        <NuevaCotizacionBtn terceros={terceros ?? []} />
      </div>

      <CotizacionesTabla cotizaciones={cotizacionesConTotal as any} origenesMap={origenesMap} estadoAbastMap={estadoAbastMap} />
    </div>
  )
}
