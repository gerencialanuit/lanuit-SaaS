import { supabase } from '@/lib/supabase'
import CotizacionForm from '@/components/CotizacionForm'
import Link from 'next/link'
export const dynamic = 'force-dynamic'

type TipoCotizacion = 'Productos' | 'Instalacion' | 'Reparaciones'

const TIPO_BADGE: Record<TipoCotizacion, { label: string; color: string }> = {
  Productos:    { label: 'Productos',    color: 'bg-zinc-700 text-zinc-300 border-zinc-600' },
  Instalacion:  { label: 'Instalación', color: 'bg-blue-500/20 text-blue-400 border-blue-500/30' },
  Reparaciones: { label: 'Reparaciones', color: 'bg-orange-500/20 text-orange-400 border-orange-500/30' },
}

export default async function NuevaCotizacionPage({
  searchParams,
}: {
  searchParams: Promise<{ pg?: string; pn?: string; tipo?: string; origen_id?: string }>
}) {
  const sp = await searchParams
  const propuestaGrupoId  = sp.pg ?? undefined
  const propuestaNumero   = sp.pn ? parseInt(sp.pn, 10) : 1
  const tipoCotizacion    = (sp.tipo as TipoCotizacion) ?? 'Productos'
  const origenId          = sp.origen_id ?? undefined

  const [{ data: terceros }, { data: proyectos }] = await Promise.all([
    supabase.from('terceros').select('id, nombre, comercial').eq('activo', true).order('nombre'),
    supabase.from('proyectos').select('id, codigo, nombre, cliente_id, comercial').eq('activo', true).order('nombre'),
  ])

  // Pre-cargar datos de cabecera: propuesta N>1 O cotización de instalación/reparación con origen
  let datosCabecera = undefined
  let subtotalOrigen: number | undefined = undefined

  if (propuestaGrupoId && propuestaNumero > 1) {
    // Flujo propuestas múltiples
    const { data: origen } = await supabase
      .from('cotizaciones')
      .select('nombre_proyecto, comercial_solicita, cliente_id, fecha_vigencia, fecha_entrega_estimada, direccion_entrega, numero_celular, encabezado, cliente:terceros(nombre)')
      .eq('propuesta_grupo_id', propuestaGrupoId)
      .eq('propuesta_numero', 1)
      .maybeSingle()

    const origenFallback = origen
      ? origen
      : (await supabase
          .from('cotizaciones')
          .select('nombre_proyecto, comercial_solicita, cliente_id, fecha_vigencia, fecha_entrega_estimada, direccion_entrega, numero_celular, encabezado, cliente:terceros(nombre)')
          .eq('id', propuestaGrupoId)
          .maybeSingle()
        ).data

    if (origenFallback) {
      datosCabecera = {
        nombre_proyecto:        origenFallback.nombre_proyecto         ?? undefined,
        comercial_solicita:     origenFallback.comercial_solicita       ?? undefined,
        cliente_id:             origenFallback.cliente_id               ?? undefined,
        cliente_nombre:         (origenFallback.cliente as any)?.nombre ?? undefined,
        fecha_vigencia:         origenFallback.fecha_vigencia           ?? undefined,
        fecha_entrega_estimada: origenFallback.fecha_entrega_estimada   ?? undefined,
        direccion_entrega:      origenFallback.direccion_entrega        ?? undefined,
        numero_celular:         origenFallback.numero_celular           ?? undefined,
        encabezado:             origenFallback.encabezado               ?? undefined,
      }
    }
  } else if (origenId && (tipoCotizacion === 'Instalacion' || tipoCotizacion === 'Reparaciones')) {
    // Flujo instalación/reparación vinculada a cotización de productos
    const [{ data: origen }, { data: lineasOrigen }] = await Promise.all([
      supabase
        .from('cotizaciones')
        .select('nombre_proyecto, comercial_solicita, cliente_id, fecha_vigencia, fecha_entrega_estimada, direccion_entrega, numero_celular, encabezado, cliente:terceros(nombre)')
        .eq('id', origenId)
        .maybeSingle(),
      supabase
        .from('cotizaciones_detalle')
        .select('valor_subtotal, cantidad, precio_unitario, descuento_pct')
        .eq('cotizacion_id', origenId),
    ])

    if (origen) {
      datosCabecera = {
        nombre_proyecto:        origen.nombre_proyecto         ?? undefined,
        comercial_solicita:     origen.comercial_solicita       ?? undefined,
        cliente_id:             origen.cliente_id               ?? undefined,
        cliente_nombre:         (origen.cliente as any)?.nombre ?? undefined,
        fecha_vigencia:         origen.fecha_vigencia           ?? undefined,
        fecha_entrega_estimada: origen.fecha_entrega_estimada   ?? undefined,
        direccion_entrega:      origen.direccion_entrega        ?? undefined,
        numero_celular:         origen.numero_celular           ?? undefined,
        encabezado:             origen.encabezado               ?? undefined,
      }
    }

    // Calcular subtotal de la cotización de productos vinculada
    if (lineasOrigen?.length) {
      subtotalOrigen = lineasOrigen.reduce((acc, l) => {
        const val = l.valor_subtotal != null
          ? Number(l.valor_subtotal)
          : Number(l.cantidad ?? 0) * Number(l.precio_unitario ?? 0) * (1 - Number(l.descuento_pct ?? 0) / 100)
        return acc + val
      }, 0)
    }
  }

  const badgeInfo = TIPO_BADGE[tipoCotizacion] ?? TIPO_BADGE.Productos

  const titulo = propuestaNumero > 1
    ? `Nueva cotización · Propuesta ${propuestaNumero}`
    : `Nueva cotización`

  return (
    <div className="space-y-5 w-full min-w-0">
      <div className="flex items-center gap-3">
        <Link href="/ventas/cotizaciones" className="text-zinc-500 hover:text-white text-sm transition-colors">
          ← Cotizaciones
        </Link>
        <span className="text-zinc-700">/</span>
        <span className="text-white text-sm">{titulo}</span>
        {/* Badge de tipo */}
        <span className={`px-2 py-0.5 rounded-full border text-xs font-bold ${badgeInfo.color}`}>
          {badgeInfo.label}
        </span>
        {propuestaNumero > 1 && (
          <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-400 border border-amber-500/30 text-xs font-bold">
            Propuesta {propuestaNumero}
          </span>
        )}
      </div>
      <CotizacionForm
        terceros={terceros ?? []}
        proyectos={proyectos ?? []}
        propuestaNumero={propuestaNumero}
        propuestaGrupoId={propuestaGrupoId}
        datosCabecera={datosCabecera}
        tipoCotizacion={tipoCotizacion}
        cotizacionOrigenId={origenId}
        subtotalOrigen={subtotalOrigen}
      />
    </div>
  )
}
