import { supabase } from '@/lib/supabase'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import ConsignacionDetalleClient from '@/components/ConsignacionDetalleClient'

export const revalidate = 0

const fmtCOP = (v: number) =>
  new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(v)
const fmtFecha = (iso: string) =>
  new Date(iso).toLocaleDateString('es-CO', { day: '2-digit', month: 'long', year: 'numeric' })

const ESTADO_STYLE: Record<string, string> = {
  Activa:    'bg-green-500/15 border-green-500/30 text-green-400',
  Liquidada: 'bg-blue-500/15  border-blue-500/30  text-blue-400',
  Cerrada:   'bg-zinc-800     border-zinc-700      text-zinc-500',
}
const TIPO_STYLE: Record<string, string> = {
  PROPIA:   'bg-amber-500/15 border-amber-500/30 text-amber-400',
  TERCEROS: 'bg-purple-500/15 border-purple-500/30 text-purple-400',
}

export default async function ConsignacionDetallePage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params

  const { data: consig } = await supabase
    .from('consignaciones')
    .select('*')
    .eq('id', id)
    .single()

  if (!consig) notFound()

  const { data: lineasRaw } = await supabase
    .from('consignaciones_detalle')
    .select('*')
    .eq('consignacion_id', id)
    .order('created_at', { ascending: true })

  const lineas = (lineasRaw ?? []).map((l: any) => ({
    ...l,
    cantidad_enviada:  Number(l.cantidad_enviada),
    cantidad_vendida:  Number(l.cantidad_vendida),
    cantidad_devuelta: Number(l.cantidad_devuelta),
    precio_unitario:   l.precio_unitario ? Number(l.precio_unitario) : null,
  }))

  // Enriquecer con costos del maestro para calcular valor
  const refs = [...new Set(lineas.map(l => l.referencia as string))]
  const costoMap: Record<string, number> = {}
  if (refs.length > 0) {
    const { data: prods } = await supabase
      .from('productos')
      .select('referencia, costo_promedio_cop, costo_unitario')
      .in('referencia', refs)
    ;(prods ?? []).forEach((p: any) => {
      costoMap[p.referencia] = Number(p.costo_promedio_cop ?? p.costo_unitario ?? 0)
    })
  }

  // KPIs totales
  const totalEnviado  = lineas.reduce((s, l) => s + l.cantidad_enviada, 0)
  const totalVendido  = lineas.reduce((s, l) => s + l.cantidad_vendida, 0)
  const totalDevuelto = lineas.reduce((s, l) => s + l.cantidad_devuelta, 0)
  const totalPendiente = totalEnviado - totalVendido - totalDevuelto

  const valorEnviado  = lineas.reduce((s, l) => s + l.cantidad_enviada  * (l.precio_unitario ?? costoMap[l.referencia] ?? 0), 0)
  const valorVendido  = lineas.reduce((s, l) => s + l.cantidad_vendida  * (l.precio_unitario ?? costoMap[l.referencia] ?? 0), 0)

  const pctVendido = totalEnviado > 0 ? Math.round((totalVendido / totalEnviado) * 100) : 0

  // Días activa / días restantes
  const hoy       = new Date()
  const inicio    = new Date(consig.fecha_inicio)
  const diasActiva = Math.floor((hoy.getTime() - inicio.getTime()) / (1000 * 60 * 60 * 24))
  const diasRestantes = consig.fecha_fin_estimada
    ? Math.floor((new Date(consig.fecha_fin_estimada).getTime() - hoy.getTime()) / (1000 * 60 * 60 * 24))
    : null

  return (
    <div className="space-y-6">

      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div>
            <div className="flex items-center gap-3 mb-1">
              <h1 className="text-2xl font-black font-mono text-white">{consig.numero_consignacion}</h1>
              <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${TIPO_STYLE[consig.tipo] ?? ''}`}>
                {consig.tipo}
              </span>
              <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${ESTADO_STYLE[consig.estado] ?? ''}`}>
                {consig.estado}
              </span>
            </div>
            <p className="text-zinc-400 text-sm">{consig.tercero_nombre}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/inventario/consignacion"
            className="text-xs text-zinc-400 hover:text-zinc-300 border border-zinc-800 px-3 py-1.5 rounded-lg transition-colors">
            ← Consignaciones
          </Link>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-5 gap-4">
        <div className="bg-zinc-950 border-t-2 border-zinc-700 rounded-xl p-4">
          <p className="text-2xl font-bold font-mono text-white">{totalEnviado.toLocaleString('es-CO')}</p>
          <p className="text-xs text-zinc-400 mt-1">Unidades enviadas</p>
        </div>
        <div className="bg-zinc-950 border-t-2 border-green-500 rounded-xl p-4">
          <p className="text-2xl font-bold font-mono text-green-400">{totalVendido.toLocaleString('es-CO')}</p>
          <p className="text-xs text-zinc-400 mt-1">Vendidas ({pctVendido}%)</p>
        </div>
        <div className="bg-zinc-950 border-t-2 border-zinc-700 rounded-xl p-4">
          <p className="text-2xl font-bold font-mono text-zinc-300">{totalDevuelto.toLocaleString('es-CO')}</p>
          <p className="text-xs text-zinc-400 mt-1">Devueltas</p>
        </div>
        <div className={`bg-zinc-950 border-t-2 rounded-xl p-4 ${totalPendiente > 0 ? 'border-amber-500' : 'border-zinc-700'}`}>
          <p className={`text-2xl font-bold font-mono ${totalPendiente > 0 ? 'text-amber-400' : 'text-zinc-400'}`}>
            {totalPendiente.toLocaleString('es-CO')}
          </p>
          <p className="text-xs text-zinc-400 mt-1">Pendientes</p>
        </div>
        <div className="bg-zinc-950 border-t-2 border-zinc-700 rounded-xl p-4">
          <p className="text-2xl font-bold font-mono text-amber-400">{fmtCOP(valorVendido)}</p>
          <p className="text-xs text-zinc-400 mt-1">Valor vendido</p>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-6">

        {/* ── Tabla de líneas (cliente) ── */}
        <div className="col-span-2">
          <ConsignacionDetalleClient
            consignacionId={id}
            lineas={lineas}
            activa={consig.estado === 'Activa'}
          />
        </div>

        {/* ── Panel de información ── */}
        <div className="space-y-4">

          {/* Info general */}
          <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-semibold text-white">Información</h3>
            <dl className="space-y-2 text-xs">
              <div className="flex justify-between">
                <dt className="text-zinc-500">Fecha inicio</dt>
                <dd className="text-zinc-200">{fmtFecha(consig.fecha_inicio)}</dd>
              </div>
              {consig.fecha_fin_estimada && (
                <div className="flex justify-between">
                  <dt className="text-zinc-500">Fecha límite</dt>
                  <dd className={diasRestantes !== null && diasRestantes < 0 ? 'text-red-400 font-bold' : diasRestantes !== null && diasRestantes <= 7 ? 'text-amber-400' : 'text-zinc-200'}>
                    {fmtFecha(consig.fecha_fin_estimada)}
                    {diasRestantes !== null && (
                      <span className="ml-1">
                        {diasRestantes < 0 ? `(${Math.abs(diasRestantes)}d vencida)` : `(${diasRestantes}d restantes)`}
                      </span>
                    )}
                  </dd>
                </div>
              )}
              <div className="flex justify-between">
                <dt className="text-zinc-500">Días activa</dt>
                <dd className="text-zinc-200">{diasActiva}d</dd>
              </div>
              {consig.condiciones && (
                <div>
                  <dt className="text-zinc-500 mb-0.5">Condiciones</dt>
                  <dd className="text-zinc-300">{consig.condiciones}</dd>
                </div>
              )}
              {consig.observaciones && (
                <div>
                  <dt className="text-zinc-500 mb-0.5">Observaciones</dt>
                  <dd className="text-zinc-300">{consig.observaciones}</dd>
                </div>
              )}
            </dl>
          </div>

          {/* Resumen financiero */}
          <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-semibold text-white">Resumen financiero</h3>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-zinc-400">Valor enviado</span>
                <span className="font-mono text-zinc-200">{fmtCOP(valorEnviado)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Valor vendido</span>
                <span className="font-mono text-green-400">{fmtCOP(valorVendido)}</span>
              </div>
              <div className="flex justify-between pt-1 border-t border-zinc-800">
                <span className="text-zinc-300 font-medium">Pendiente por liquidar</span>
                <span className="font-mono text-amber-400 font-bold">{fmtCOP(valorEnviado - valorVendido)}</span>
              </div>
            </div>

            {/* Barra progreso */}
            <div>
              <div className="flex justify-between text-[10px] text-zinc-400 mb-1">
                <span>Completado</span>
                <span className="font-mono">{pctVendido}%</span>
              </div>
              <div className="h-2 bg-zinc-800 rounded-full overflow-hidden">
                <div className="h-full bg-green-500 rounded-full transition-all" style={{ width: `${pctVendido}%` }} />
              </div>
            </div>
          </div>

          {/* Acciones de estado */}
          {consig.estado === 'Activa' && (
            <ConsignacionDetalleClient
              consignacionId={id}
              lineas={lineas}
              activa={true}
              soloAccionesEstado
            />
          )}
        </div>
      </div>
    </div>
  )
}
