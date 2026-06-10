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

export default async function NotasCreditoPage() {
  const [{ data: nc }, { data: nd }] = await Promise.all([
    supabase.from('notas_credito')
      .select('id, numero_nota, factura_id, cliente_id, motivo, descripcion, valor, estado, created_at')
      .order('created_at', { ascending: false }),
    supabase.from('notas_debito')
      .select('id, numero_nota, factura_id, cliente_id, motivo, descripcion, valor, estado, dias_mora, tasa_mora_pct, created_at')
      .order('created_at', { ascending: false }),
  ])

  // Clientes y facturas
  const cids = [...new Set([...(nc ?? []), ...(nd ?? [])].map(n => n.cliente_id).filter(Boolean))]
  const fids = [...new Set([...(nc ?? []), ...(nd ?? [])].map(n => n.factura_id).filter(Boolean))]
  let clienteMap: Record<string, string> = {}
  let facturaMap: Record<string, string> = {}

  if (cids.length > 0) {
    const { data: t } = await supabase.from('terceros').select('id, nombre').in('id', cids)
    ;(t ?? []).forEach(c => { clienteMap[c.id] = c.nombre })
  }
  if (fids.length > 0) {
    const { data: f } = await supabase.from('facturas').select('id, numero_factura').in('id', fids)
    ;(f ?? []).forEach(f => { facturaMap[f.id] = f.numero_factura })
  }

  const totalNC = (nc ?? []).reduce((s, n) => s + Number(n.valor), 0)
  const totalND = (nd ?? []).reduce((s, n) => s + Number(n.valor), 0)

  const ESTADO = { Emitida: 'bg-blue-500/20 text-blue-300', Borrador: 'bg-zinc-800 text-zinc-400', Anulada: 'bg-zinc-800 text-zinc-600' }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Notas Crédito / Débito</h1>
        <p className="text-zinc-500 text-sm mt-0.5">Ajustes y correcciones sobre facturas emitidas</p>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: 'Notas Crédito',       value: String((nc ?? []).length),    color: 'text-blue-400' },
          { label: 'Valor total NC',       value: fmtCOP(totalNC),              color: 'text-blue-400' },
          { label: 'Notas Débito',         value: String((nd ?? []).length),    color: 'text-orange-400' },
          { label: 'Valor total ND',       value: fmtCOP(totalND),              color: 'text-orange-400' },
        ].map(k => (
          <div key={k.label} className="bg-zinc-900 border border-zinc-800 rounded-xl p-4">
            <p className="text-xs text-zinc-500 mb-1">{k.label}</p>
            <p className={`text-xl font-bold ${k.color}`}>{k.value}</p>
          </div>
        ))}
      </div>

      {/* Notas Crédito */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-zinc-800">
          <h2 className="text-sm font-semibold text-zinc-300">Notas Crédito <span className="text-zinc-600 font-normal">(reducen valor de factura)</span></h2>
        </div>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-zinc-800 text-zinc-500 text-xs">
              <th className="text-left px-4 py-2.5">N° Nota</th>
              <th className="text-left px-4 py-2.5">Factura</th>
              <th className="text-left px-4 py-2.5 hidden md:table-cell">Cliente</th>
              <th className="text-left px-4 py-2.5">Motivo</th>
              <th className="text-right px-4 py-2.5">Valor</th>
              <th className="text-right px-4 py-2.5">Estado</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800/50">
            {(nc ?? []).map(n => (
              <tr key={n.id} className="hover:bg-zinc-800/30 transition-colors">
                <td className="px-4 py-3 font-mono text-blue-400 text-xs">{n.numero_nota}</td>
                <td className="px-4 py-3">
                  <Link href={`/finanzas/facturas/${n.factura_id}`} className="font-mono text-amber-400 text-xs hover:underline">
                    {facturaMap[n.factura_id] ?? '—'}
                  </Link>
                </td>
                <td className="px-4 py-3 text-zinc-400 text-xs hidden md:table-cell">{clienteMap[n.cliente_id ?? ''] ?? '—'}</td>
                <td className="px-4 py-3">
                  <span className="text-zinc-300 text-xs">{n.motivo}</span>
                  {n.descripcion && <p className="text-zinc-600 text-[10px]">{n.descripcion}</p>}
                </td>
                <td className="px-4 py-3 text-right text-blue-400 font-medium">− {fmtCOP(Number(n.valor))}</td>
                <td className="px-4 py-3 text-right">
                  <span className={`text-xs px-2 py-0.5 rounded-full ${ESTADO[n.estado as keyof typeof ESTADO] ?? 'bg-zinc-800 text-zinc-400'}`}>
                    {n.estado}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {(nc ?? []).length === 0 && <p className="text-center py-8 text-zinc-600 text-sm">Sin notas crédito</p>}
      </div>

      {/* Notas Débito */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-zinc-800">
          <h2 className="text-sm font-semibold text-zinc-300">Notas Débito <span className="text-zinc-600 font-normal">(aumentan valor de factura)</span></h2>
        </div>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-zinc-800 text-zinc-500 text-xs">
              <th className="text-left px-4 py-2.5">N° Nota</th>
              <th className="text-left px-4 py-2.5">Factura</th>
              <th className="text-left px-4 py-2.5 hidden md:table-cell">Cliente</th>
              <th className="text-left px-4 py-2.5">Motivo</th>
              <th className="text-left px-4 py-2.5 hidden lg:table-cell">Mora</th>
              <th className="text-right px-4 py-2.5">Valor</th>
              <th className="text-right px-4 py-2.5">Estado</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800/50">
            {(nd ?? []).map(n => (
              <tr key={n.id} className="hover:bg-zinc-800/30 transition-colors">
                <td className="px-4 py-3 font-mono text-orange-400 text-xs">{n.numero_nota}</td>
                <td className="px-4 py-3">
                  <Link href={`/finanzas/facturas/${n.factura_id}`} className="font-mono text-amber-400 text-xs hover:underline">
                    {facturaMap[n.factura_id] ?? '—'}
                  </Link>
                </td>
                <td className="px-4 py-3 text-zinc-400 text-xs hidden md:table-cell">{clienteMap[n.cliente_id ?? ''] ?? '—'}</td>
                <td className="px-4 py-3 text-zinc-300 text-xs">{n.motivo}</td>
                <td className="px-4 py-3 text-zinc-500 text-xs hidden lg:table-cell">
                  {n.dias_mora ? `${n.dias_mora}d @ ${n.tasa_mora_pct}%` : '—'}
                </td>
                <td className="px-4 py-3 text-right text-orange-400 font-medium">+ {fmtCOP(Number(n.valor))}</td>
                <td className="px-4 py-3 text-right">
                  <span className={`text-xs px-2 py-0.5 rounded-full ${ESTADO[n.estado as keyof typeof ESTADO] ?? 'bg-zinc-800 text-zinc-400'}`}>
                    {n.estado}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {(nd ?? []).length === 0 && <p className="text-center py-8 text-zinc-600 text-sm">Sin notas débito</p>}
      </div>
    </div>
  )
}
