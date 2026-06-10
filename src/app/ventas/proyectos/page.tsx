import { supabase } from '@/lib/supabase'
import CRMKanban from '@/components/CRMKanban'
export const revalidate = 30

export default async function CRMPage() {

  const [
    { data: proyectosRaw },
    { data: cotizaciones },
    { data: pedidos },
    { data: invRaw },
    { data: tercerosRaw },
    { data: comercialesRaw },
    { data: ciudadesRaw },
    { data: origenesLeadRaw },
    { data: tiposClienteRaw },
  ] = await Promise.all([
    supabase.from('proyectos').select('id, codigo, nombre, cliente_id, responsable, comercial, fase_crm, activo').eq('activo', true).order('nombre'),
    supabase.from('cotizaciones').select('id, nombre_proyecto, cliente_id, estado, comercial_solicita'),
    supabase.from('pedidos').select('id, nombre_proyecto, cliente_id'),
    supabase.from('inventario_resumen').select('stock_disponible, cantidad, disponible'),
    supabase.from('terceros').select('id, id_tercero, nombre, comercial, ciudad').eq('activo', true).order('nombre'),
    supabase.from('comerciales').select('id, nombre').eq('activo', true).order('nombre'),
    supabase.from('ciudades').select('id, nombre, departamento, activo').eq('activo', true).order('nombre'),
    supabase.from('origenes_lead').select('id, canal, subcanal, activo').eq('activo', true).order('canal'),
    supabase.from('tipos_cliente').select('id, nombre, activo').eq('activo', true).order('nombre'),
  ])

  const proyectos = proyectosRaw ?? []
  const cots      = cotizaciones ?? []
  const fsms      = pedidos ?? []

  // Mapa de clientes
  const clienteIds = [...new Set(proyectos.map(p => p.cliente_id).filter(Boolean))]
  let tercerosMap: Record<string, string> = {}
  if (clienteIds.length > 0) {
    ;(tercerosRaw ?? []).forEach(x => { tercerosMap[x.id] = x.nombre })
  }

  // Totales de cotizaciones
  const cotIds = cots.map(c => c.id)
  let totalesMap: Record<string, number> = {}
  if (cotIds.length > 0) {
    const { data: lineas } = await supabase
      .from('cotizaciones_detalle')
      .select('cotizacion_id, cantidad, precio_unitario, descuento_pct')
      .in('cotizacion_id', cotIds)
    ;(lineas ?? []).forEach(l => {
      const v = (l.cantidad ?? 0) * (l.precio_unitario ?? 0) * (1 - (l.descuento_pct ?? 0) / 100)
      totalesMap[l.cotizacion_id] = (totalesMap[l.cotizacion_id] ?? 0) + v
    })
  }

  // Stock disponible global
  const invDisponible = (invRaw ?? []).reduce((s: number, r: any) => {
    return s + Number(r.stock_disponible ?? r.cantidad ?? r.disponible ?? 0)
  }, 0)
  const hayStock = invDisponible > 0

  // Helpers de match proyecto ↔ cotización/FSM
  function matchNombre(a: string | null, b: string | null) {
    return a && b && a.toLowerCase().trim() === b.toLowerCase().trim()
  }
  function cotsDeProyecto(p: typeof proyectos[0]) {
    return cots.filter(c =>
      matchNombre(c.nombre_proyecto, p.nombre) ||
      (p.cliente_id && c.cliente_id === p.cliente_id)
    )
  }
  function fsmsDeProyecto(p: typeof proyectos[0]) {
    return fsms.filter(f =>
      matchNombre(f.nombre_proyecto, p.nombre) ||
      (p.cliente_id && (f as any).cliente_id === p.cliente_id)
    )
  }

  // Ensamblar tarjetas
  const tarjetas = proyectos.map(p => {
    const cotsProy = cotsDeProyecto(p)
    const fsmsProy = fsmsDeProyecto(p)
    const total    = cotsProy.reduce((s, c) => s + (totalesMap[c.id] ?? 0), 0)
    // Comercial: primero del proyecto, luego de la primera cotización
    const comercial = p.comercial ?? cotsProy[0]?.comercial_solicita ?? ''

    return {
      id:               p.id,
      codigo:           p.codigo,
      nombre_proyecto:  p.nombre,
      comercial,
      cliente:          p.cliente_id ? (tercerosMap[p.cliente_id] ?? '—') : '—',
      total,
      fase_crm:         p.fase_crm ?? 'FASE_1',
      tiene_cotizacion: cotsProy.length > 0,
      tiene_fsm:        fsmsProy.length > 0,
      cubre_stock:      hayStock && total === 0 && cotsProy.length === 0,
    }
  })

  // Lista única de comerciales para el filtro
  const comercialesLista = [...new Set(
    tarjetas.map(t => t.comercial).filter(Boolean)
  )].sort()

  return (
    <div className="h-full flex flex-col">
      <CRMKanban
        tarjetas={tarjetas}
        comercialesLista={comercialesLista}
        terceros={tercerosRaw ?? []}
        comerciales={(comercialesRaw ?? []).map(c => c.nombre)}
        ciudades={ciudadesRaw ?? []}
        origenesLead={origenesLeadRaw ?? []}
        tiposCliente={tiposClienteRaw ?? []}
      />
    </div>
  )
}
