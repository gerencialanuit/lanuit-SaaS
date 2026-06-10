import { supabase } from '@/lib/supabase'
export const revalidate = 3600

function fmtCOP(n: number) {
  return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(n)
}
function mesLabel(offset: number): string {
  const d = new Date()
  d.setMonth(d.getMonth() + offset)
  return d.toLocaleDateString('es-CO', { month: 'long', year: 'numeric' })
}

export default async function FlujoCajaPage() {
  const hoy = new Date()

  // ── Entradas proyectadas: facturas pendientes por cuota o por vencimiento ──
  const { data: facturas } = await supabase
    .from('facturas')
    .select('id, saldo_pendiente, fecha_vencimiento, estado')
    .not('estado', 'in', '("Pagada","Anulada","Borrador")')
    .gt('saldo_pendiente', 0)

  // ── Cuotas pendientes ──
  const facIds = (facturas ?? []).map(f => f.id)
  let cuotas: { factura_id: string; fecha_vencimiento: string; valor: number; valor_pagado: number }[] = []
  if (facIds.length > 0) {
    const { data } = await supabase
      .from('facturas_cuotas')
      .select('factura_id, fecha_vencimiento, valor, valor_pagado')
      .in('factura_id', facIds)
      .in('estado', ['Pendiente', 'Parcial'])
    cuotas = data ?? []
  }

  // ── OCs pendientes de pago (salidas proyectadas) ──
  const { data: ocs } = await supabase
    .from('ordenes_compra')
    .select('id, total_estimado, moneda, fecha_estimada_entrega, estado')
    .in('estado', ['Enviada', 'Confirmada', 'En Tránsito'])

  // ── Construir proyección 6 meses ──
  const meses = Array.from({ length: 6 }, (_, i) => {
    const inicio = new Date(hoy.getFullYear(), hoy.getMonth() + i, 1)
    const fin    = new Date(hoy.getFullYear(), hoy.getMonth() + i + 1, 0)
    return { label: mesLabel(i), inicio, fin, entradas: 0, salidas: 0 }
  })

  // Asignar facturas/cuotas a meses
  facturas?.forEach(f => {
    if (!f.fecha_vencimiento) {
      // Sin fecha → asignar al mes actual
      const m = meses[0]
      if (m) m.entradas += Number(f.saldo_pendiente)
      return
    }
    const fVenc = new Date(f.fecha_vencimiento)
    const mesIdx = meses.findIndex(m => fVenc >= m.inicio && fVenc <= m.fin)
    if (mesIdx >= 0) {
      // Si tiene cuotas, las cuotas ya cubren el saldo → no duplicar
      const tieneCuotas = cuotas.some(c => c.factura_id === f.id)
      if (!tieneCuotas) meses[mesIdx].entradas += Number(f.saldo_pendiente)
    }
  })

  // Cuotas a meses
  cuotas.forEach(c => {
    const cVenc = new Date(c.fecha_vencimiento)
    const mesIdx = meses.findIndex(m => cVenc >= m.inicio && cVenc <= m.fin)
    if (mesIdx >= 0) meses[mesIdx].entradas += Number(c.valor) - Number(c.valor_pagado)
  })

  // OCs a meses (salidas estimadas — si no hay fecha se asignan al mes corriente)
  ocs?.forEach(oc => {
    const fechaOC = oc.fecha_estimada_entrega ? new Date(oc.fecha_estimada_entrega) : new Date()
    const mesIdx  = meses.findIndex(m => fechaOC >= m.inicio && fechaOC <= m.fin)
    if (mesIdx >= 0) meses[mesIdx].salidas += Number(oc.total_estimado ?? 0)
    else if (fechaOC < meses[0].inicio) meses[0].salidas += Number(oc.total_estimado ?? 0)
  })

  const maxVal = Math.max(...meses.flatMap(m => [m.entradas, m.salidas]), 1)

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Flujo de Caja Proyectado</h1>
        <p className="text-zinc-500 text-sm mt-0.5">Próximos 6 meses — entradas vs. salidas estimadas</p>
      </div>

      <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl px-4 py-3 text-sm text-amber-300">
        ℹ Esta proyección es estimada. <strong>Entradas</strong> = facturas pendientes por vencimiento/cuota. <strong>Salidas</strong> = OCs activas por fecha estimada entrega.
      </div>

      {/* Gráfico de barras simple */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5">
        <div className="flex items-end gap-3 h-48">
          {meses.map((m, i) => {
            const hEntry = m.entradas > 0 ? Math.max((m.entradas / maxVal) * 180, 4) : 0
            const hSalida = m.salidas > 0 ? Math.max((m.salidas / maxVal) * 180, 4) : 0
            const neto = m.entradas - m.salidas
            return (
              <div key={i} className="flex-1 flex flex-col items-center gap-1">
                <div className="w-full flex gap-0.5 items-end h-44">
                  <div className="flex-1 flex flex-col justify-end">
                    <div className="w-full rounded-t bg-emerald-500/60 hover:bg-emerald-500 transition-colors"
                      style={{ height: `${hEntry}px` }}
                      title={`Entradas: ${fmtCOP(m.entradas)}`} />
                  </div>
                  <div className="flex-1 flex flex-col justify-end">
                    <div className="w-full rounded-t bg-red-500/60 hover:bg-red-500 transition-colors"
                      style={{ height: `${hSalida}px` }}
                      title={`Salidas: ${fmtCOP(m.salidas)}`} />
                  </div>
                </div>
                <p className="text-[10px] text-zinc-500 text-center capitalize leading-tight">
                  {m.label.split(' ')[0]}
                </p>
                <p className={`text-[10px] font-bold ${neto >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                  {neto >= 0 ? '+' : ''}{fmtCOP(neto)}
                </p>
              </div>
            )
          })}
        </div>
        <div className="flex gap-6 justify-center mt-4 text-xs text-zinc-500">
          <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-emerald-500/60 inline-block" /> Entradas (facturas)</span>
          <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-red-500/60 inline-block" /> Salidas (OCs)</span>
        </div>
      </div>

      {/* Tabla detalle */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-zinc-800">
          <h2 className="text-sm font-semibold text-zinc-300">Detalle mensual</h2>
        </div>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-zinc-800 text-zinc-500 text-xs">
              <th className="text-left px-4 py-2.5">Mes</th>
              <th className="text-right px-4 py-2.5 text-emerald-400">Entradas</th>
              <th className="text-right px-4 py-2.5 text-red-400">Salidas</th>
              <th className="text-right px-4 py-2.5">Neto</th>
              <th className="text-right px-4 py-2.5">Acumulado</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800/50">
            {(() => {
              let acum = 0
              return meses.map((m, i) => {
                const neto = m.entradas - m.salidas
                acum += neto
                return (
                  <tr key={i} className="hover:bg-zinc-800/20">
                    <td className="px-4 py-3 text-zinc-300 capitalize">{m.label}</td>
                    <td className="px-4 py-3 text-right text-emerald-400">{m.entradas > 0 ? fmtCOP(m.entradas) : <span className="text-zinc-700">—</span>}</td>
                    <td className="px-4 py-3 text-right text-red-400">{m.salidas > 0 ? fmtCOP(m.salidas) : <span className="text-zinc-700">—</span>}</td>
                    <td className={`px-4 py-3 text-right font-semibold ${neto >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                      {neto >= 0 ? '+' : ''}{fmtCOP(neto)}
                    </td>
                    <td className={`px-4 py-3 text-right text-xs ${acum >= 0 ? 'text-zinc-400' : 'text-red-400'}`}>
                      {fmtCOP(acum)}
                    </td>
                  </tr>
                )
              })
            })()}
          </tbody>
        </table>
      </div>
    </div>
  )
}
