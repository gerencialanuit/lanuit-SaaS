import { supabase } from '@/lib/supabase'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import CRMDetalle from '@/components/CRMDetalle'

export const revalidate = 30

export default async function CRMDetallePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params

  const { data: proyecto } = await supabase
    .from('proyectos')
    .select('id, codigo, nombre, cliente_id, responsable, fase_crm, fecha_inicio, activo')
    .eq('id', id)
    .single()

  if (!proyecto) return notFound()

  const { data: tercero } = proyecto.cliente_id
    ? await supabase
        .from('terceros')
        .select('id, nombre, comercial, email, telefono')
        .eq('id', proyecto.cliente_id)
        .single()
    : { data: null }

  const { data: cotizaciones } = await supabase
    .from('cotizaciones')
    .select('id, numero_cotizacion, nombre_proyecto, estado, created_at, comercial_solicita, fecha_vigencia')
    .or(
      `nombre_proyecto.ilike.%${proyecto.nombre}%${proyecto.cliente_id ? `,cliente_id.eq.${proyecto.cliente_id}` : ''}`
    )
    .order('created_at', { ascending: true })

  const { data: pedidos } = await supabase
    .from('pedidos')
    .select('id, numero_fsm, nombre_proyecto, estado, created_at')
    .ilike('nombre_proyecto', `%${proyecto.nombre}%`)
    .order('created_at', { ascending: true })

  const { data: actividades } = await supabase
    .from('crm_actividades')
    .select('*')
    .eq('proyecto_id', id)
    .order('fecha', { ascending: true })

  // Compute cotización totals from line items
  const cotIds = (cotizaciones ?? []).map(c => c.id)
  let totalesMap: Record<string, number> = {}
  if (cotIds.length > 0) {
    const { data: lineas } = await supabase
      .from('cotizaciones_detalle')
      .select('cotizacion_id, cantidad, precio_unitario, descuento_pct')
      .in('cotizacion_id', cotIds)
    ;(lineas ?? []).forEach((l: { cotizacion_id: string; cantidad: number | null; precio_unitario: number | null; descuento_pct: number | null }) => {
      const v =
        (l.cantidad ?? 0) *
        (l.precio_unitario ?? 0) *
        (1 - (l.descuento_pct ?? 0) / 100)
      totalesMap[l.cotizacion_id] = (totalesMap[l.cotizacion_id] ?? 0) + v
    })
  }

  const cotsEnriquecidas = (cotizaciones ?? []).map(c => ({
    ...c,
    total: totalesMap[c.id] ?? 0,
  }))

  return (
    <div className="max-w-4xl space-y-0">
      <div className="flex items-center gap-3 px-0 pb-4">
        <Link
          href="/ventas/proyectos"
          className="text-zinc-500 hover:text-white text-sm transition-colors"
        >
          ← CRM
        </Link>
        <span className="text-zinc-700">/</span>
        <span className="text-zinc-300 text-sm">{proyecto.nombre}</span>
      </div>
      <CRMDetalle
        proyecto={proyecto}
        tercero={tercero ?? null}
        cotizaciones={cotsEnriquecidas}
        pedidos={pedidos ?? []}
        actividades={actividades ?? []}
      />
    </div>
  )
}
