import { supabase } from '@/lib/supabase'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import ConteoEjecucion from '@/components/ConteoEjecucion'

export const revalidate = 0  // siempre fresco durante la ejecución

export type ConteoLinea = {
  id:               string
  referencia:       string
  descripcion:      string | null
  ubicacion:        string | null
  cantidad_sistema: number
  cantidad_contada: number | null
  diferencia:       number | null
  estado_linea:     'Pendiente' | 'Contado' | 'Ajustado'
  ajuste_generado:  boolean
  notas:            string | null
  contado_por:      string | null
  fecha_conteo:     string | null
}

const ESTADO_STYLES: Record<string, string> = {
  Programado:   'bg-zinc-800 text-zinc-300 border border-zinc-700',
  'En Curso':   'bg-blue-500/15 text-blue-400 border border-blue-500/30',
  Contado:      'bg-amber-500/15 text-amber-400 border border-amber-500/30',
  Reconciliado: 'bg-green-500/15 text-green-400 border border-green-500/30',
  Cancelado:    'bg-red-500/15 text-red-400 border border-red-500/30',
}

const fmtFecha = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'
const fmtNum = (n: number) => n.toLocaleString('es-CO', { maximumFractionDigits: 2 })

export default async function ConteoDetallePage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params

  const { data: conteoRaw } = await supabase
    .from('conteos_inventario')
    .select('*')
    .eq('id', id)
    .single()

  if (!conteoRaw) notFound()

  const conteo = conteoRaw as any

  // Líneas del conteo
  const { data: lineasRaw } = await supabase
    .from('conteos_detalle')
    .select('*')
    .eq('conteo_id', id)
    .order('referencia')

  const lineas: ConteoLinea[] = (lineasRaw ?? []).map((l: any) => ({
    id:               l.id,
    referencia:       l.referencia,
    descripcion:      l.descripcion,
    ubicacion:        l.ubicacion,
    cantidad_sistema: Number(l.cantidad_sistema),
    cantidad_contada: l.cantidad_contada != null ? Number(l.cantidad_contada) : null,
    diferencia:       l.diferencia != null ? Number(l.diferencia) : null,
    estado_linea:     l.estado_linea,
    ajuste_generado:  l.ajuste_generado ?? false,
    notas:            l.notas,
    contado_por:      l.contado_por,
    fecha_conteo:     l.fecha_conteo,
  }))

  // Resumen
  const totalLineas    = lineas.length
  const contadas       = lineas.filter(l => l.estado_linea !== 'Pendiente').length
  const conDiferencia  = lineas.filter(l => l.diferencia !== null && l.diferencia !== 0).length
  const sinDiferencia  = lineas.filter(l => l.diferencia !== null && l.diferencia === 0).length
  const pctAvance      = totalLineas > 0 ? Math.round((contadas / totalLineas) * 100) : 0
  const ira            = contadas > 0 ? Math.round((sinDiferencia / contadas) * 100) : null

  return (
    <div className="space-y-6">

      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-xs text-zinc-500">
        <Link href="/inventario/conteos" className="hover:text-zinc-300 transition-colors">Conteos</Link>
        <span>›</span>
        <span className="text-white font-mono">{conteo.numero_conteo}</span>
      </div>

      {/* Header */}
      <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-3 mb-1">
              <h1 className="text-xl font-bold font-mono text-white">{conteo.numero_conteo}</h1>
              <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full border ${ESTADO_STYLES[conteo.estado] ?? ''}`}>
                {conteo.estado}
              </span>
            </div>
            {conteo.nombre && <p className="text-zinc-400 text-sm">{conteo.nombre}</p>}
          </div>
          <Link href="/inventario/conteos"
            className="shrink-0 text-xs text-zinc-400 hover:text-zinc-300 border border-zinc-800 px-3 py-1.5 rounded-lg transition-colors">
            ← Volver
          </Link>
        </div>

        {/* Meta info */}
        <div className="grid grid-cols-4 gap-6 mt-5 pt-5 border-t border-zinc-800">
          <div>
            <p className="text-[10px] text-zinc-500 uppercase tracking-widest mb-1">Ciclo</p>
            <p className="text-sm text-white">{conteo.ciclo ?? 'Spot'}</p>
          </div>
          <div>
            <p className="text-[10px] text-zinc-500 uppercase tracking-widest mb-1">Clasificación ABC</p>
            <p className={`text-sm font-bold ${
              conteo.clasificacion_abc === 'A' ? 'text-green-400' :
              conteo.clasificacion_abc === 'B' ? 'text-amber-400' :
              conteo.clasificacion_abc === 'C' ? 'text-zinc-400' : 'text-zinc-300'
            }`}>
              Clase {conteo.clasificacion_abc}
            </p>
          </div>
          <div>
            <p className="text-[10px] text-zinc-500 uppercase tracking-widest mb-1">Fecha programada</p>
            <p className="text-sm text-white">{fmtFecha(conteo.fecha_programada)}</p>
          </div>
          <div>
            <p className="text-[10px] text-zinc-500 uppercase tracking-widest mb-1">Ubicación</p>
            <p className="text-sm text-white">{conteo.ubicacion ?? 'Todas las bodegas'}</p>
          </div>
        </div>

        {/* KPIs del conteo */}
        <div className="grid grid-cols-5 gap-4 mt-5">
          <div className="bg-zinc-900 rounded-xl p-3 text-center">
            <p className="text-xl font-bold font-mono text-white">{totalLineas}</p>
            <p className="text-[10px] text-zinc-500 mt-0.5">Referencias</p>
          </div>
          <div className="bg-zinc-900 rounded-xl p-3 text-center">
            <p className="text-xl font-bold font-mono text-white">{contadas}</p>
            <p className="text-[10px] text-zinc-500 mt-0.5">Contadas</p>
          </div>
          <div className="bg-zinc-900 rounded-xl p-3 text-center">
            <p className={`text-xl font-bold font-mono ${pctAvance === 100 ? 'text-green-400' : 'text-amber-400'}`}>{pctAvance}%</p>
            <p className="text-[10px] text-zinc-500 mt-0.5">Avance</p>
          </div>
          <div className={`bg-zinc-900 rounded-xl p-3 text-center ${conDiferencia > 0 ? 'ring-1 ring-red-500/30' : ''}`}>
            <p className={`text-xl font-bold font-mono ${conDiferencia > 0 ? 'text-red-400' : 'text-zinc-400'}`}>{conDiferencia}</p>
            <p className="text-[10px] text-zinc-500 mt-0.5">Con diferencia</p>
          </div>
          <div className="bg-zinc-900 rounded-xl p-3 text-center">
            <p className={`text-xl font-bold font-mono ${ira !== null ? (ira >= 95 ? 'text-green-400' : ira >= 85 ? 'text-amber-400' : 'text-red-400') : 'text-zinc-600'}`}>
              {ira !== null ? `${ira}%` : '—'}
            </p>
            <p className="text-[10px] text-zinc-500 mt-0.5">IRA</p>
          </div>
        </div>
      </div>

      {/* Componente de ejecución / reconciliación
          key fuerza remontaje cuando cambia estado o cantidad de líneas,
          evitando el bug de useState(prop) que no se actualiza en refresh */}
      <ConteoEjecucion
        key={`${conteo.estado}-${lineas.length}-${conteo.total_contadas}`}
        conteo={conteo}
        lineas={lineas}
      />

    </div>
  )
}
