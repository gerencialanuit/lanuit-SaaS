import { supabase } from '@/lib/supabase'
import ProyectosCliente from '@/components/ProyectosCliente'
export const revalidate = 30

export default async function ProyectosPage() {
  const [
    { data: proyectosRaw },
    { data: terceros },
    { data: cotizaciones },
    { data: pedidos },
    { data: comerciales },
    { data: ciudades },
    { data: origenesLead },
    { data: tiposCliente },
  ] = await Promise.all([
    supabase.from('proyectos').select('*, fase_crm').order('codigo', { ascending: false }),
    supabase.from('terceros').select('id, id_tercero, nombre, comercial, ciudad').eq('activo', true).order('nombre'),
    supabase.from('cotizaciones').select('id, nombre_proyecto, cliente_id, numero_cotizacion'),
    supabase.from('pedidos').select('id, nombre_proyecto, numero_cotizacion'),
    supabase.from('comerciales').select('id, nombre').eq('activo', true).order('nombre'),
    supabase.from('ciudades').select('id, nombre, departamento, activo').eq('activo', true).order('nombre'),
    supabase.from('origenes_lead').select('id, canal, subcanal, activo').eq('activo', true).order('canal'),
    supabase.from('tipos_cliente').select('id, nombre, activo').eq('activo', true).order('nombre'),
  ])

  // Totales de cotizaciones desde sus líneas
  const cotIds = (cotizaciones ?? []).map(c => c.id)
  let cotTotalesMap: Record<string, number> = {}
  if (cotIds.length > 0) {
    const { data: lineas } = await supabase
      .from('cotizaciones_detalle')
      .select('cotizacion_id, cantidad, precio_unitario, descuento_pct')
      .in('cotizacion_id', cotIds)
    ;(lineas ?? []).forEach(l => {
      const v = (l.cantidad ?? 0) * (l.precio_unitario ?? 0) * (1 - (l.descuento_pct ?? 0) / 100)
      cotTotalesMap[l.cotizacion_id] = (cotTotalesMap[l.cotizacion_id] ?? 0) + v
    })
  }

  // Mapa numero_cotizacion → total (para cruzar con pedidos)
  const numCotTotalMap: Record<string, number> = {}
  ;(cotizaciones ?? []).forEach(c => {
    if (c.numero_cotizacion) {
      numCotTotalMap[c.numero_cotizacion] = cotTotalesMap[c.id] ?? 0
    }
  })

  // Join manual terceros
  const tercerosMap = Object.fromEntries(
    (terceros ?? []).map(t => [t.id, t])
  )

  function matchNombre(a: string | null, b: string | null) {
    return a && b && a.toLowerCase().trim() === b.toLowerCase().trim()
  }

  const proyectos = (proyectosRaw ?? []).map(p => {
    // Cotizaciones del proyecto
    const cotsProy = (cotizaciones ?? []).filter(c =>
      matchNombre(c.nombre_proyecto, p.nombre) ||
      (p.cliente_id && c.cliente_id === p.cliente_id)
    )
    const total_cotizacion = cotsProy.reduce((s, c) => s + (cotTotalesMap[c.id] ?? 0), 0)

    // Pedidos FSM del proyecto
    const fsmsProy = (pedidos ?? []).filter(f =>
      matchNombre(f.nombre_proyecto, p.nombre)
    )
    // Total FSM = suma de las cotizaciones referenciadas en cada pedido
    const total_fsm = fsmsProy.reduce((s, f) => {
      if (f.numero_cotizacion) return s + (numCotTotalMap[f.numero_cotizacion] ?? 0)
      // Sin cotización referenciada: usa el total de cotizaciones del proyecto
      return s + total_cotizacion
    }, 0)

    return {
      ...p,
      cliente:          p.cliente_id ? (tercerosMap[p.cliente_id] ?? null) : null,
      total_cotizacion,
      total_fsm:        fsmsProy.length > 0 ? total_fsm : null,
    }
  })

  return <ProyectosCliente proyectos={proyectos} terceros={terceros ?? []} comerciales={comerciales ?? []} ciudades={ciudades ?? []} origenesLead={origenesLead ?? []} tiposCliente={tiposCliente ?? []} />
}
