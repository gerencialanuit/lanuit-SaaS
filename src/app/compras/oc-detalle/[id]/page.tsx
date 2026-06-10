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
}

type Historial = {
  id: string
  estado_anterior: string | null
  estado_nuevo: string
  usuario: string | null
  fecha: string
  motivo: string | null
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

  const { data: historial = [] } = await supabase
    .from('ordenes_compra_historial')
    .select('*')
    .eq('orden_compra_id', id)
    .order('fecha', { ascending: false })

  const totalSolicitado = (lineas ?? []).reduce((s: number, l: any) => s + Number(l.cantidad_solicitada), 0)
  const totalRecibido   = (lineas ?? []).reduce((s: number, l: any) => s + Number(l.cantidad_recibida), 0)
  const pctCompletitud  = totalSolicitado > 0 ? (totalRecibido / totalSolicitado) * 100 : 0

  let diasETA: number | null = null
  if (oc.fecha_estimada_entrega) {
    const hoy = new Date(); hoy.setHours(0, 0, 0, 0)
    diasETA = Math.floor((new Date(oc.fecha_estimada_entrega).getTime() - hoy.getTime()) / 86400000)
  }

  const fmtCOP = (v: number | null) =>
    v ? new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(v) : '—'

  const fmtFecha = (iso: string | null) => {
    if (!iso) return '—'
    const [y, m, d] = iso.split('T')[0].split('-')
    return `${d}/${m}/${y}`
  }

  return (
    <div className="space-y-6">
      {/* Encabezado con botón Volver */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm">
          <Link href="/operaciones/ordenes-compra" className="text-zinc-400 hover:text-zinc-300">Operaciones</Link>
          <span className="text-zinc-600">/</span>
          <Link href="/operaciones/ordenes-compra" className="text-zinc-400 hover:text-zinc-300">Órdenes</Link>
          <span className="text-zinc-600">/</span>
          <span className="text-zinc-300">{oc.numero_oc}</span>
        </div>
        <Link href="/operaciones/ordenes-compra"
          className="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 rounded-lg text-zinc-400 hover:text-white text-sm font-medium transition-colors">
          ← Volver al listado
        </Link>
      </div>

      <DetalleOCHeader oc={oc} diasETA={diasETA} />

      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: 'Total estimado',  value: fmtCOP(oc.total_estimado),          color: 'text-amber-400' },
          { label: 'Solicitado total', value: totalSolicitado.toLocaleString(),   color: 'text-white' },
          { label: 'Recibido total',  value: totalRecibido.toLocaleString(),      color: 'text-amber-400' },
          { label: '% Completitud',   value: pctCompletitud.toFixed(0) + '%',     color: pctCompletitud >= 100 ? 'text-green-400' : pctCompletitud >= 50 ? 'text-amber-400' : 'text-red-400' },
        ].map(k => (
          <div key={k.label} className="bg-zinc-950 border border-zinc-800 rounded-xl p-4">
            <p className={`text-2xl font-bold ${k.color}`}>{k.value}</p>
            <p className="text-xs text-zinc-500 mt-1 uppercase tracking-wider">{k.label}</p>
          </div>
        ))}
      </div>

      {/* Tabla de líneas */}
      <div>
        <h2 className="text-xl font-bold text-white mb-4">Líneas de la OC</h2>
        <LineasOCTabla lineas={lineas as LineaOC[]} ocId={id} />
      </div>

      {/* Historial */}
      {(historial ?? []).length > 0 && (
        <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-6">
          <h2 className="text-lg font-bold text-white mb-4">📜 Historial de cambios</h2>
          <div className="space-y-3">
            {(historial ?? []).map((h: Historial) => (
              <div key={h.id} className="flex items-start gap-4 pb-3 border-b border-zinc-800/50 last:border-b-0">
                <div className="text-2xl">📝</div>
                <div className="flex-1">
                  <div className="flex items-baseline gap-2 flex-wrap">
                    <span className="text-sm text-zinc-300">
                      {h.estado_anterior && <span className="text-zinc-500">{h.estado_anterior}</span>}
                      {h.estado_anterior && <span className="text-zinc-600 mx-1">→</span>}
                      <span className="text-white font-semibold">{h.estado_nuevo}</span>
                    </span>
                    <span className="text-xs text-zinc-500">{fmtFecha(h.fecha)}</span>
                  </div>
                  {h.motivo   && <p className="text-xs text-zinc-500 mt-1">Motivo: {h.motivo}</p>}
                  {h.usuario  && <p className="text-xs text-zinc-600 mt-1">Por: {h.usuario}</p>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
