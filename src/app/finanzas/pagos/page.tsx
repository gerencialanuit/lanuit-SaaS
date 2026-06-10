import { supabase } from '@/lib/supabase'
import Link from 'next/link'
export const revalidate = 30

function fmtCOP(n: number) {
  return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(n)
}
function fmtFecha(s: string | null) {
  if (!s) return '—'
  return new Date(s).toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' })
}

export default async function PagosPage() {
  // Recibos de caja
  const { data: recibos } = await supabase
    .from('recibos_caja')
    .select('id, numero_recibo, cliente_id, valor, concepto, fecha_recibo, pago_id')
    .order('fecha_recibo', { ascending: false })
    .limit(200)

  // Pagos con distribución
  const { data: pagos } = await supabase
    .from('pagos')
    .select('id, numero_pago, cliente_id, fecha_pago, monto_total, metodo_pago, referencia_bancaria, banco, estado')
    .order('fecha_pago', { ascending: false })
    .limit(200)

  // Clientes
  const cids = [...new Set([
    ...(recibos ?? []).map(r => r.cliente_id),
    ...(pagos ?? []).map(p => p.cliente_id),
  ].filter(Boolean))]
  let clienteMap: Record<string, string> = {}
  if (cids.length > 0) {
    const { data: t } = await supabase.from('terceros').select('id, nombre').in('id', cids)
    ;(t ?? []).forEach(c => { clienteMap[c.id] = c.nombre })
  }

  // KPIs mes actual
  const inicioMes = new Date(); inicioMes.setDate(1); inicioMes.setHours(0, 0, 0, 0)
  const pagosEsteMes = (pagos ?? []).filter(p => new Date(p.fecha_pago) >= inicioMes)
  const totalMes     = pagosEsteMes.reduce((s, p) => s + Number(p.monto_total), 0)
  const totalGeneral = (pagos ?? []).reduce((s, p) => s + Number(p.monto_total), 0)

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Pagos & Recibos de Caja</h1>
        <p className="text-zinc-500 text-sm mt-0.5">Historial de cobros registrados</p>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
        {[
          { label: 'Cobrado este mes',    value: fmtCOP(totalMes),     color: 'text-emerald-400', sub: `${pagosEsteMes.length} pagos` },
          { label: 'Total histórico',     value: fmtCOP(totalGeneral), color: 'text-white',        sub: `${(pagos ?? []).length} pagos` },
          { label: 'Recibos generados',   value: String((recibos ?? []).length), color: 'text-zinc-300', sub: 'documentos' },
        ].map(k => (
          <div key={k.label} className="bg-zinc-900 border border-zinc-800 rounded-xl p-4">
            <p className="text-xs text-zinc-500 mb-1">{k.label}</p>
            <p className={`text-xl font-bold ${k.color}`}>{k.value}</p>
            <p className="text-xs text-zinc-600 mt-1">{k.sub}</p>
          </div>
        ))}
      </div>

      {/* Tabla pagos */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-zinc-800 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-zinc-300">Pagos registrados</h2>
        </div>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-zinc-800 text-zinc-500 text-xs">
              <th className="text-left px-4 py-2.5">N° Pago</th>
              <th className="text-left px-4 py-2.5">Cliente</th>
              <th className="text-left px-4 py-2.5 hidden md:table-cell">Fecha</th>
              <th className="text-left px-4 py-2.5 hidden lg:table-cell">Método</th>
              <th className="text-left px-4 py-2.5 hidden lg:table-cell">Referencia</th>
              <th className="text-right px-4 py-2.5">Monto</th>
              <th className="text-right px-4 py-2.5">Recibo</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800/50">
            {(pagos ?? []).map(p => {
              const recibo = (recibos ?? []).find(r => r.pago_id === p.id)
              return (
                <tr key={p.id} className="hover:bg-zinc-800/30 transition-colors">
                  <td className="px-4 py-3 font-mono text-amber-400 text-xs">{p.numero_pago}</td>
                  <td className="px-4 py-3 text-zinc-300 truncate max-w-[160px]">
                    {clienteMap[p.cliente_id ?? ''] ?? '—'}
                  </td>
                  <td className="px-4 py-3 text-zinc-500 text-xs hidden md:table-cell">{fmtFecha(p.fecha_pago)}</td>
                  <td className="px-4 py-3 text-zinc-400 text-xs hidden lg:table-cell">{p.metodo_pago}</td>
                  <td className="px-4 py-3 text-zinc-500 text-xs hidden lg:table-cell">
                    {p.banco && <span className="mr-1">{p.banco}</span>}
                    {p.referencia_bancaria ?? '—'}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold text-emerald-400">{fmtCOP(Number(p.monto_total))}</td>
                  <td className="px-4 py-3 text-right text-xs text-zinc-500 font-mono">
                    {recibo ? recibo.numero_recibo : '—'}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {(pagos ?? []).length === 0 && (
          <p className="text-center py-10 text-zinc-600 text-sm">No hay pagos registrados aún</p>
        )}
      </div>

      {/* Recibos de caja */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-zinc-800">
          <h2 className="text-sm font-semibold text-zinc-300">Recibos de caja</h2>
        </div>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-zinc-800 text-zinc-500 text-xs">
              <th className="text-left px-4 py-2.5">N° Recibo</th>
              <th className="text-left px-4 py-2.5">Cliente</th>
              <th className="text-left px-4 py-2.5 hidden md:table-cell">Fecha</th>
              <th className="text-left px-4 py-2.5 hidden lg:table-cell">Concepto</th>
              <th className="text-right px-4 py-2.5">Valor</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800/50">
            {(recibos ?? []).map(r => (
              <tr key={r.id} className="hover:bg-zinc-800/30 transition-colors">
                <td className="px-4 py-3 font-mono text-zinc-400 text-xs">{r.numero_recibo}</td>
                <td className="px-4 py-3 text-zinc-300 truncate max-w-[160px]">
                  {clienteMap[r.cliente_id ?? ''] ?? '—'}
                </td>
                <td className="px-4 py-3 text-zinc-500 text-xs hidden md:table-cell">{fmtFecha(r.fecha_recibo)}</td>
                <td className="px-4 py-3 text-zinc-500 text-xs hidden lg:table-cell truncate max-w-[200px]">
                  {r.concepto ?? '—'}
                </td>
                <td className="px-4 py-3 text-right font-semibold text-emerald-400">{fmtCOP(Number(r.valor))}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {(recibos ?? []).length === 0 && (
          <p className="text-center py-10 text-zinc-600 text-sm">No hay recibos aún</p>
        )}
      </div>
    </div>
  )
}
