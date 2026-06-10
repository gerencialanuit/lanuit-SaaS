import { supabase } from '@/lib/supabase'
import Link from 'next/link'
export const revalidate = 30

const ESTADO_STYLES: Record<string, string> = {
  Borrador:             'bg-zinc-800 text-zinc-400',
  Emitida:              'bg-blue-500/20 text-blue-300',
  'Parcialmente Pagada':'bg-amber-500/20 text-amber-300',
  Pagada:               'bg-emerald-500/20 text-emerald-400',
  Vencida:              'bg-red-500/20 text-red-400',
  Anulada:              'bg-zinc-800 text-zinc-600 line-through',
}

function fmtCOP(n: number) {
  return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(n)
}
function fmtFecha(s: string | null) {
  if (!s) return '—'
  return new Date(s).toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' })
}

export default async function FacturasPage() {
  // ── Facturas ──
  const { data: facturas } = await supabase
    .from('facturas')
    .select('id, numero_factura, cliente_id, comercial, fecha_emision, fecha_vencimiento, total_neto, total_pagado, saldo_pendiente, anticipos_aplicados, estado, moneda_origen, condiciones_pago')
    .order('created_at', { ascending: false })

  // ── Nombres de clientes ──
  const clienteIds = [...new Set((facturas ?? []).map(f => f.cliente_id).filter(Boolean))]
  let clienteMap: Record<string, string> = {}
  if (clienteIds.length > 0) {
    const { data: terceros } = await supabase.from('terceros').select('id, nombre').in('id', clienteIds)
    ;(terceros ?? []).forEach(t => { clienteMap[t.id] = t.nombre })
  }

  const rows = (facturas ?? []).map(f => ({
    ...f,
    cliente_nombre: clienteMap[f.cliente_id ?? ''] ?? 'Sin cliente',
  }))

  // ── KPIs ──
  const activas   = rows.filter(f => !['Anulada', 'Borrador'].includes(f.estado))
  const totalFact = activas.reduce((s, f) => s + Number(f.total_neto), 0)
  const totalCobr = activas.reduce((s, f) => s + Number(f.total_pagado) + Number(f.anticipos_aplicados), 0)
  const totalPend = activas.reduce((s, f) => s + Number(f.saldo_pendiente), 0)
  const totalVenc = rows.filter(f => f.estado === 'Vencida').reduce((s, f) => s + Number(f.saldo_pendiente), 0)

  const grupos: Record<string, typeof rows> = {
    Vencida:              [],
    Emitida:              [],
    'Parcialmente Pagada':[],
    Borrador:             [],
    Pagada:               [],
    Anulada:              [],
  }
  rows.forEach(f => {
    if (grupos[f.estado]) grupos[f.estado].push(f)
    else grupos['Emitida'].push(f)
  })

  const ordenGrupos = ['Vencida', 'Emitida', 'Parcialmente Pagada', 'Borrador', 'Pagada', 'Anulada']

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Facturas</h1>
          <p className="text-zinc-500 text-sm mt-0.5">Documentos de cobro — Fase 6</p>
        </div>
        <Link
          href="/finanzas/facturas/nueva"
          className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-black font-semibold rounded-lg text-sm transition-colors"
        >
          + Nueva Factura
        </Link>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Facturado',   value: fmtCOP(totalFact), sub: `${activas.length} facturas activas`,     color: 'text-white' },
          { label: 'Total Cobrado',     value: fmtCOP(totalCobr), sub: `${Math.round(totalFact > 0 ? (totalCobr/totalFact)*100 : 0)}% recaudo`, color: 'text-emerald-400' },
          { label: 'Saldo Pendiente',   value: fmtCOP(totalPend), sub: 'Por cobrar',                              color: 'text-amber-400' },
          { label: 'Cartera Vencida',   value: fmtCOP(totalVenc), sub: `${rows.filter(f=>f.estado==='Vencida').length} facturas vencidas`, color: totalVenc > 0 ? 'text-red-400' : 'text-zinc-500' },
        ].map(k => (
          <div key={k.label} className="bg-zinc-900 border border-zinc-800 rounded-xl p-4">
            <p className="text-xs text-zinc-500 mb-1">{k.label}</p>
            <p className={`text-xl font-bold ${k.color}`}>{k.value}</p>
            <p className="text-xs text-zinc-600 mt-1">{k.sub}</p>
          </div>
        ))}
      </div>

      {/* Tabla por estado */}
      {ordenGrupos.map(estado => {
        const lista = grupos[estado]
        if (!lista || lista.length === 0) return null
        const subtotal = lista.reduce((s, f) => s + Number(f.saldo_pendiente), 0)
        return (
          <div key={estado}>
            <div className="flex items-center gap-3 mb-2">
              <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${ESTADO_STYLES[estado] ?? 'bg-zinc-800 text-zinc-400'}`}>
                {estado}
              </span>
              <span className="text-zinc-600 text-xs">{lista.length} factura{lista.length !== 1 ? 's' : ''}</span>
              {subtotal > 0 && <span className="text-zinc-500 text-xs ml-auto">{fmtCOP(subtotal)} pendiente</span>}
            </div>
            <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-zinc-800 text-zinc-500 text-xs">
                    <th className="text-left px-4 py-2.5">N° Factura</th>
                    <th className="text-left px-4 py-2.5">Cliente</th>
                    <th className="text-left px-4 py-2.5 hidden md:table-cell">Emisión</th>
                    <th className="text-left px-4 py-2.5 hidden lg:table-cell">Vencimiento</th>
                    <th className="text-right px-4 py-2.5">Total</th>
                    <th className="text-right px-4 py-2.5">Saldo</th>
                    <th className="px-4 py-2.5"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/50">
                  {lista.map(f => {
                    const hoy = new Date()
                    const venc = f.fecha_vencimiento ? new Date(f.fecha_vencimiento) : null
                    const diasVenc = venc ? Math.floor((hoy.getTime() - venc.getTime()) / (1000 * 60 * 60 * 24)) : null
                    return (
                      <tr key={f.id} className="hover:bg-zinc-800/30 transition-colors">
                        <td className="px-4 py-3 font-mono text-amber-400 font-medium text-xs">
                          {f.numero_factura}
                          {f.moneda_origen !== 'COP' && (
                            <span className="ml-1.5 text-[10px] text-zinc-500">{f.moneda_origen}</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-zinc-300 max-w-[180px] truncate">{f.cliente_nombre}</td>
                        <td className="px-4 py-3 text-zinc-500 text-xs hidden md:table-cell">{fmtFecha(f.fecha_emision)}</td>
                        <td className="px-4 py-3 text-xs hidden lg:table-cell">
                          {venc ? (
                            <span className={
                              diasVenc !== null && diasVenc > 0 ? 'text-red-400' :
                              diasVenc !== null && diasVenc > -7 ? 'text-amber-400' :
                              'text-zinc-500'
                            }>
                              {fmtFecha(f.fecha_vencimiento)}
                              {diasVenc !== null && diasVenc > 0 && <span className="ml-1">({diasVenc}d vencida)</span>}
                            </span>
                          ) : <span className="text-zinc-700">—</span>}
                        </td>
                        <td className="px-4 py-3 text-right text-zinc-300">{fmtCOP(Number(f.total_neto))}</td>
                        <td className="px-4 py-3 text-right font-semibold">
                          <span className={Number(f.saldo_pendiente) <= 0 ? 'text-emerald-400' : 'text-amber-300'}>
                            {fmtCOP(Number(f.saldo_pendiente))}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Link
                            href={`/finanzas/facturas/${f.id}`}
                            className="text-xs text-zinc-400 hover:text-amber-400 transition-colors"
                          >
                            Ver →
                          </Link>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )
      })}

      {rows.length === 0 && (
        <div className="text-center py-16 text-zinc-600">
          <p className="text-4xl mb-3">🧾</p>
          <p className="font-medium text-zinc-400">No hay facturas aún</p>
          <p className="text-sm mt-1">Crea la primera desde una cotización aprobada</p>
          <Link href="/finanzas/facturas/nueva" className="mt-4 inline-block px-4 py-2 bg-amber-500 hover:bg-amber-400 text-black font-semibold rounded-lg text-sm">
            + Nueva Factura
          </Link>
        </div>
      )}
    </div>
  )
}
