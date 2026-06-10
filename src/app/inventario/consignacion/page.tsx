import { supabase } from '@/lib/supabase'
import Link from 'next/link'
import ConsignacionForm from '@/components/ConsignacionForm'

export const revalidate = 30

const fmtCOP = (v: number) =>
  new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(v)
const fmtFecha = (iso: string) =>
  new Date(iso).toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' })

const ESTADO_STYLE: Record<string, string> = {
  Activa:    'bg-green-500/15 border-green-500/30 text-green-400',
  Liquidada: 'bg-blue-500/15  border-blue-500/30  text-blue-400',
  Cerrada:   'bg-zinc-800     border-zinc-700      text-zinc-500',
}
const TIPO_STYLE: Record<string, string> = {
  PROPIA:    'bg-amber-500/15 border-amber-500/30 text-amber-400',
  TERCEROS:  'bg-purple-500/15 border-purple-500/30 text-purple-400',
}

export default async function ConsignacionPage() {
  const { data: raw, error } = await supabase
    .from('consignaciones')
    .select('id, numero_consignacion, tipo, tercero_nombre, estado, fecha_inicio, fecha_fin_estimada, condiciones, created_at')
    .order('created_at', { ascending: false })
    .limit(200)

  if (error?.code === '42P01') {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold text-white">Consignaciones</h1>
        <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-8 text-center space-y-3">
          <p className="text-amber-400 font-semibold">⚠️ Migración pendiente</p>
          <p className="text-zinc-400 text-sm">
            Ejecuta <code className="bg-zinc-900 px-1.5 py-0.5 rounded text-amber-300">sql/fase5_consignacion.sql</code> en Supabase.
          </p>
        </div>
      </div>
    )
  }

  const consigs = raw ?? []

  // Enriquecer con conteo y totales de detalle
  const ids = consigs.map(c => c.id)
  const detalleMap: Record<string, { lineas: number; enviado: number; vendido: number; devuelto: number }> = {}
  if (ids.length > 0) {
    const { data: dets } = await supabase
      .from('consignaciones_detalle')
      .select('consignacion_id, cantidad_enviada, cantidad_vendida, cantidad_devuelta')
      .in('consignacion_id', ids)
    ;(dets ?? []).forEach((d: any) => {
      const k = d.consignacion_id
      if (!detalleMap[k]) detalleMap[k] = { lineas: 0, enviado: 0, vendido: 0, devuelto: 0 }
      detalleMap[k].lineas   += 1
      detalleMap[k].enviado  += Number(d.cantidad_enviada)
      detalleMap[k].vendido  += Number(d.cantidad_vendida)
      detalleMap[k].devuelto += Number(d.cantidad_devuelta)
    })
  }

  // KPIs
  const activas   = consigs.filter(c => c.estado === 'Activa').length
  const liquidadas = consigs.filter(c => c.estado === 'Liquidada').length

  // Agrupar por tipo
  const propias   = consigs.filter(c => c.tipo === 'PROPIA')
  const terceros  = consigs.filter(c => c.tipo === 'TERCEROS')

  return (
    <div className="space-y-6">

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Consignaciones</h1>
          <p className="text-zinc-400 text-sm mt-0.5">
            Mercancía propia en clientes y de proveedores en nuestra bodega
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/inventario"
            className="text-xs text-zinc-400 hover:text-zinc-300 border border-zinc-800 px-3 py-1.5 rounded-lg transition-colors">
            ← Inventario
          </Link>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-4 gap-4">
        <div className={`bg-zinc-950 border-t-2 rounded-xl p-4 ${activas > 0 ? 'border-green-500' : 'border-zinc-700'}`}>
          <p className={`text-2xl font-bold font-mono ${activas > 0 ? 'text-green-400' : 'text-zinc-400'}`}>{activas}</p>
          <p className="text-xs text-zinc-400 mt-1">Activas</p>
        </div>
        <div className="bg-zinc-950 border-t-2 border-zinc-700 rounded-xl p-4">
          <p className="text-2xl font-bold font-mono text-amber-400">{propias.filter(c => c.estado === 'Activa').length}</p>
          <p className="text-xs text-zinc-400 mt-1">Propias activas</p>
        </div>
        <div className="bg-zinc-950 border-t-2 border-zinc-700 rounded-xl p-4">
          <p className="text-2xl font-bold font-mono text-purple-400">{terceros.filter(c => c.estado === 'Activa').length}</p>
          <p className="text-xs text-zinc-400 mt-1">Terceros activas</p>
        </div>
        <div className="bg-zinc-950 border-t-2 border-zinc-700 rounded-xl p-4">
          <p className="text-2xl font-bold font-mono text-blue-400">{liquidadas}</p>
          <p className="text-xs text-zinc-400 mt-1">Liquidadas</p>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-6">

        {/* ── Tabla de consignaciones ── */}
        <div className="col-span-2 space-y-4">

          {consigs.length === 0 ? (
            <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-16 text-center">
              <p className="text-4xl mb-3">📦</p>
              <p className="text-zinc-400 text-sm">No hay consignaciones registradas</p>
            </div>
          ) : (
            <div className="bg-zinc-950 border border-zinc-800 rounded-2xl overflow-hidden">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-zinc-500 uppercase tracking-wider border-b border-zinc-800 bg-zinc-900/40">
                    <th className="text-left px-4 py-3">Número</th>
                    <th className="text-left px-4 py-3">Tipo</th>
                    <th className="text-left px-4 py-3">Tercero</th>
                    <th className="text-right px-3 py-3">Líneas</th>
                    <th className="text-right px-3 py-3">Vendido</th>
                    <th className="text-left px-3 py-3">Estado</th>
                    <th className="text-left px-4 py-3">Inicio</th>
                    <th className="px-4 py-3" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/50">
                  {consigs.map((c: any) => {
                    const det = detalleMap[c.id] ?? { lineas: 0, enviado: 0, vendido: 0, devuelto: 0 }
                    const pct = det.enviado > 0 ? Math.round((det.vendido / det.enviado) * 100) : 0
                    return (
                      <tr key={c.id} className="hover:bg-zinc-900/40 transition-colors">
                        <td className="px-4 py-2.5 font-mono text-amber-400 font-bold text-[11px]">{c.numero_consignacion}</td>
                        <td className="px-4 py-2.5">
                          <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full border ${TIPO_STYLE[c.tipo] ?? ''}`}>
                            {c.tipo}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-zinc-300 max-w-[160px] truncate" title={c.tercero_nombre}>
                          {c.tercero_nombre}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono text-zinc-400 tabular-nums">{det.lineas}</td>
                        <td className="px-3 py-2.5 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <span className="font-mono text-zinc-300 tabular-nums">{pct}%</span>
                            <div className="w-12 h-1 bg-zinc-800 rounded-full overflow-hidden">
                              <div className={`h-full rounded-full ${pct >= 75 ? 'bg-green-500' : pct >= 25 ? 'bg-amber-500' : 'bg-red-500'}`}
                                style={{ width: `${pct}%` }} />
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-2.5">
                          <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full border ${ESTADO_STYLE[c.estado] ?? ''}`}>
                            {c.estado}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-zinc-500">{fmtFecha(c.fecha_inicio)}</td>
                        <td className="px-4 py-2.5 text-right">
                          <Link href={`/inventario/consignacion/${c.id}`}
                            className="text-[10px] text-zinc-500 hover:text-amber-400 transition-colors">Ver →</Link>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* ── Panel lateral ── */}
        <div className="space-y-4">
          <ConsignacionForm />
          <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-semibold text-white">Tipos de consignación</h3>
            <div className="space-y-3 text-xs">
              <div className="bg-amber-500/10 border border-amber-500/20 rounded-lg p-3">
                <p className="font-bold text-amber-400 mb-1">📤 PROPIA</p>
                <p className="text-zinc-400">Nuestra mercancía enviada a un cliente para que la venda por nosotros. Solo pagamos lo que él no logre vender (devolución).</p>
              </div>
              <div className="bg-purple-500/10 border border-purple-500/20 rounded-lg p-3">
                <p className="font-bold text-purple-400 mb-1">📥 TERCEROS</p>
                <p className="text-zinc-400">Mercancía de un proveedor en nuestra bodega. Nosotros la vendemos y le liquidamos periódicamente. Lo que no vendemos, se devuelve.</p>
              </div>
            </div>
          </div>
        </div>

      </div>
    </div>
  )
}
