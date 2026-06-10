import { supabase } from '@/lib/supabase'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import LineasOCTabla from '@/components/LineasOCTabla'
import DetalleOCHeader from '@/components/DetalleOCHeader'

export const revalidate = 10

type LineaOC = {
  id: string
  referencia: string
  descripcion: string | null
  unidad_medida: string | null
  cantidad_solicitada: number
  cantidad_recibida: number
  costo_unitario: number | null
  moneda: string | null
  subtotal: number | null
  fsm_numeros: string[] | null
  estado_linea_oc: string
  ubicacion_id: string | null
  ubicacion_nombre: string | null
}

type Historial = {
  id: string
  estado_anterior: string | null
  estado_nuevo: string
  usuario: string | null
  fecha: string
  motivo: string | null
}

const ESTADO_HISTORIAL_COLOR: Record<string, string> = {
  'Borrador':        'bg-zinc-500',
  'Enviada':         'bg-blue-500',
  'Confirmada':      'bg-purple-500',
  'En Tránsito':     'bg-sky-500',
  'Entrega Parcial': 'bg-amber-500',
  'Recibida':        'bg-green-500',
  'Cancelada':       'bg-red-500',
}

const fmtFecha = (iso: string | null) => {
  if (!iso) return '—'
  const dt = new Date(iso)
  return dt.toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' })
}

const fmtHora = (iso: string | null) => {
  if (!iso) return ''
  const dt = new Date(iso)
  return dt.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit', hour12: false })
}

export default async function DetalleOCPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params

  const { data: oc, error: errOC } = await supabase
    .from('ordenes_compra')
    .select('*')
    .eq('id', id)
    .single()

  if (errOC || !oc) return notFound()

  const { data: lineas = [] } = await supabase
    .from('ordenes_compra_detalle')
    .select('*')
    .eq('orden_compra_id', id)

  // Enriquecer líneas con la ubicación del FSM que las originó
  const fsmNums = [...new Set((lineas ?? []).flatMap((l: any) => l.fsm_numeros ?? []))]
  let fsmUbicMap: Record<string, { id: string; nombre: string }> = {}
  try {
    if (fsmNums.length > 0) {
      const { data: pedidosUb } = await supabase
        .from('pedidos')
        .select('numero_fsm, ubicacion_id')
        .in('numero_fsm', fsmNums)
        .not('ubicacion_id', 'is', null)
      const ubicIds = [...new Set((pedidosUb ?? []).map((p: any) => p.ubicacion_id).filter(Boolean))]
      if (ubicIds.length > 0) {
        const { data: ubics } = await supabase
          .from('ubicaciones')
          .select('id, nombre')
          .in('id', ubicIds)
        const ubicNombres = Object.fromEntries((ubics ?? []).map((u: any) => [u.id, u.nombre]))
        for (const p of pedidosUb ?? []) {
          if (p.numero_fsm && p.ubicacion_id)
            fsmUbicMap[p.numero_fsm] = { id: p.ubicacion_id, nombre: ubicNombres[p.ubicacion_id] ?? '' }
        }
      }
    }
  } catch { /* ubicacion_id aún no migrado en pedidos */ }

  const lineasConUbicacion = (lineas ?? []).map((l: any) => {
    const fsm = l.fsm_numeros?.[0]
    const ub  = fsm ? fsmUbicMap[fsm] : null
    return { ...l, ubicacion_id: ub?.id ?? null, ubicacion_nombre: ub?.nombre ?? null }
  })

  const { data: historial = [] } = await supabase
    .from('ordenes_compra_historial')
    .select('*')
    .eq('orden_compra_id', id)
    .order('fecha', { ascending: false })

  // Agregar FSMs únicos asociados a esta OC
  const fsmNumerosOC = [...new Set(
    (lineasConUbicacion as any[]).flatMap((l: any) => l.fsm_numeros ?? [])
  )] as string[]

  // Resolver numero_fsm → id de pedido para hacer los badges clicables
  let fsmPedidoMap: Record<string, string> = {}
  if (fsmNumerosOC.length > 0) {
    const { data: pedidosFsm } = await supabase
      .from('pedidos')
      .select('id, numero_fsm')
      .in('numero_fsm', fsmNumerosOC)
    for (const p of pedidosFsm ?? []) {
      if (p.numero_fsm) fsmPedidoMap[p.numero_fsm] = p.id
    }
  }

  // Historial de cambios de fecha ETA
  const { data: historialEta = [] } = await supabase
    .from('ordenes_compra_cambios_eta')
    .select('*')
    .eq('orden_compra_id', id)
    .order('created_at', { ascending: false })

  let diasETA: number | null = null
  if (oc.fecha_estimada_entrega) {
    const hoy = new Date(); hoy.setHours(0, 0, 0, 0)
    diasETA = Math.floor((new Date(oc.fecha_estimada_entrega).getTime() - hoy.getTime()) / 86400000)
  }

  return (
    <div className="space-y-5">

      {/* ── BREADCRUMB ──────────────────────────────────────── */}
      <div className="flex items-center justify-between">
        <nav className="flex items-center gap-1.5 text-xs text-zinc-600">
          <Link href="/operaciones/ordenes-compra" className="hover:text-zinc-400 transition-colors">Operaciones</Link>
          <span>/</span>
          <Link href="/operaciones/ordenes-compra" className="hover:text-zinc-400 transition-colors">Órdenes de Compra</Link>
          <span>/</span>
          <span className="text-zinc-400 font-semibold">{oc.numero_oc}</span>
        </nav>
        <Link href="/operaciones/ordenes-compra"
          className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-500 hover:text-zinc-300 text-xs font-semibold transition-colors">
          ← Volver
        </Link>
      </div>

      {/* ── HEADER ──────────────────────────────────────────── */}
      <DetalleOCHeader oc={oc} diasETA={diasETA} lineas={lineasConUbicacion as LineaOC[]} historialEta={historialEta ?? []} fsmNumeros={fsmNumerosOC} fsmPedidoMap={fsmPedidoMap} />

      {/* ── LÍNEAS ──────────────────────────────────────────── */}
      <LineasOCTabla lineas={lineasConUbicacion as LineaOC[]} ocId={id} />

      {/* ── HISTORIAL ───────────────────────────────────────── */}
      {(historial ?? []).length > 0 && (
        <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-6">
          <h2 className="text-sm font-bold text-white mb-5 flex items-center gap-2">
            <span className="text-zinc-500">🕐</span>
            Historial de cambios
            <span className="px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-400 text-xs font-semibold">
              {(historial ?? []).length}
            </span>
          </h2>

          {/* Timeline */}
          <div className="relative pl-5">
            {/* Línea vertical */}
            <div className="absolute left-[7px] top-2 bottom-2 w-px bg-zinc-800" />

            <div className="space-y-5">
              {(historial ?? []).map((h: Historial, i: number) => {
                const dotColor = ESTADO_HISTORIAL_COLOR[h.estado_nuevo] ?? 'bg-zinc-600'
                return (
                  <div key={h.id} className="relative flex gap-4">
                    {/* Dot */}
                    <div className={`absolute -left-5 top-1 w-3.5 h-3.5 rounded-full border-2 border-zinc-950 ${dotColor} shrink-0`} />

                    {/* Contenido */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-baseline gap-2 flex-wrap">
                        <div className="flex items-center gap-1.5 text-sm">
                          {h.estado_anterior && (
                            <>
                              <span className="text-zinc-400 font-medium">{h.estado_anterior}</span>
                              <span className="text-zinc-500">→</span>
                            </>
                          )}
                          <span className="text-white font-bold">{h.estado_nuevo}</span>
                        </div>
                        <div className="ml-auto flex items-center gap-2 shrink-0">
                          <span className="text-[10px] text-zinc-400 tabular-nums">{fmtFecha(h.fecha)}</span>
                          <span className="text-[10px] text-zinc-700 tabular-nums">{fmtHora(h.fecha)}</span>
                        </div>
                      </div>
                      {(h.motivo || h.usuario) && (
                        <div className="mt-1 flex flex-wrap gap-3">
                          {h.motivo && (
                            <p className="text-xs text-white bg-zinc-900 border border-zinc-800 rounded-lg px-2.5 py-1">
                              {h.motivo}
                            </p>
                          )}
                          {h.usuario && h.usuario !== 'sistema' && (
                            <p className="text-xs text-zinc-700">por {h.usuario}</p>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
