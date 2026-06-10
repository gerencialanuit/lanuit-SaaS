import { supabase } from '@/lib/supabase'
import Link from 'next/link'
export const revalidate = 60

function fmtCOP(n: number) {
  return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(n)
}
function fmtFecha(s: string | null) {
  if (!s) return '—'
  return new Date(s).toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' })
}

type BucketKey = 'Al día' | '1-30d' | '31-60d' | '61-90d' | '91-120d' | '+120d'
const BUCKETS: BucketKey[] = ['Al día', '1-30d', '31-60d', '61-90d', '91-120d', '+120d']
const BUCKET_COLORS: Record<BucketKey, string> = {
  'Al día':  'text-emerald-400',
  '1-30d':   'text-yellow-400',
  '31-60d':  'text-amber-400',
  '61-90d':  'text-orange-400',
  '91-120d': 'text-red-400',
  '+120d':   'text-red-600',
}

function getBucket(diasVencida: number): BucketKey {
  if (diasVencida <= 0)   return 'Al día'
  if (diasVencida <= 30)  return '1-30d'
  if (diasVencida <= 60)  return '31-60d'
  if (diasVencida <= 90)  return '61-90d'
  if (diasVencida <= 120) return '91-120d'
  return '+120d'
}

export default async function CarteraPage() {
  // Facturas activas con saldo
  const { data: facturas } = await supabase
    .from('facturas')
    .select('id, numero_factura, cliente_id, comercial, fecha_emision, fecha_vencimiento, total_neto, total_pagado, anticipos_aplicados, saldo_pendiente, estado, condiciones_pago')
    .not('estado', 'in', '("Pagada","Anulada","Borrador")')
    .gt('saldo_pendiente', 0)
    .order('fecha_vencimiento', { ascending: true })

  // Nombres de clientes
  const clienteIds = [...new Set((facturas ?? []).map(f => f.cliente_id).filter(Boolean))]
  let clienteMap: Record<string, string> = {}
  if (clienteIds.length > 0) {
    const { data: t } = await supabase.from('terceros').select('id, nombre').in('id', clienteIds)
    ;(t ?? []).forEach(c => { clienteMap[c.id] = c.nombre })
  }

  const hoy = new Date()

  // Enriquecer y calcular aging
  const rows = (facturas ?? []).map(f => {
    const venc = f.fecha_vencimiento ? new Date(f.fecha_vencimiento) : null
    const diasVencida = venc
      ? Math.floor((hoy.getTime() - venc.getTime()) / (1000 * 60 * 60 * 24))
      : -999
    return {
      ...f,
      cliente_nombre: clienteMap[f.cliente_id ?? ''] ?? 'Sin cliente',
      dias_vencida: diasVencida,
      bucket: getBucket(diasVencida),
    }
  })

  // Agrupar por cliente para el estado de cuenta
  const porCliente: Record<string, { nombre: string; clienteId: string; facturas: typeof rows; total_saldo: number }> = {}
  rows.forEach(f => {
    const cid = f.cliente_id ?? 'sin-cliente'
    if (!porCliente[cid]) {
      porCliente[cid] = { nombre: f.cliente_nombre, clienteId: cid, facturas: [], total_saldo: 0 }
    }
    porCliente[cid].facturas.push(f)
    porCliente[cid].total_saldo += Number(f.saldo_pendiente)
  })
  const clientesOrdenados = Object.values(porCliente)
    .sort((a, b) => b.total_saldo - a.total_saldo)

  // Aging totals
  const agingTotals: Record<BucketKey, number> = { 'Al día': 0, '1-30d': 0, '31-60d': 0, '61-90d': 0, '91-120d': 0, '+120d': 0 }
  rows.forEach(f => { agingTotals[f.bucket] += Number(f.saldo_pendiente) })
  const totalCartera = rows.reduce((s, f) => s + Number(f.saldo_pendiente), 0)

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Cartera & Aging</h1>
          <p className="text-zinc-500 text-sm mt-0.5">Saldos pendientes por cobrar — {rows.length} facturas</p>
        </div>
        <div className="text-right">
          <p className="text-xs text-zinc-500">Total cartera</p>
          <p className="text-2xl font-black text-amber-400">{fmtCOP(totalCartera)}</p>
        </div>
      </div>

      {/* Aging bands */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5">
        <h2 className="text-sm font-semibold text-zinc-300 mb-4">Distribución de cartera (Aging)</h2>
        <div className="grid grid-cols-3 md:grid-cols-6 gap-3">
          {BUCKETS.map(b => {
            const val = agingTotals[b]
            const pct = totalCartera > 0 ? (val / totalCartera) * 100 : 0
            return (
              <div key={b} className="text-center">
                <p className="text-xs text-zinc-600 mb-1">{b}</p>
                <p className={`text-lg font-bold ${BUCKET_COLORS[b]}`}>{fmtCOP(val)}</p>
                <div className="h-1 bg-zinc-800 rounded-full mt-1.5 overflow-hidden">
                  <div className={`h-full rounded-full ${
                    b === 'Al día' ? 'bg-emerald-500' :
                    b === '1-30d'  ? 'bg-yellow-500' :
                    b === '31-60d' ? 'bg-amber-500' :
                    b === '61-90d' ? 'bg-orange-500' :
                    'bg-red-500'
                  }`} style={{ width: `${Math.min(pct, 100)}%` }} />
                </div>
                <p className="text-[10px] text-zinc-600 mt-0.5">{pct.toFixed(1)}%</p>
              </div>
            )
          })}
        </div>
      </div>

      {/* Por cliente */}
      <div className="space-y-4">
        <h2 className="text-sm font-semibold text-zinc-400">Por cliente</h2>
        {clientesOrdenados.map(c => {
          const agingCliente: Record<BucketKey, number> = { 'Al día': 0, '1-30d': 0, '31-60d': 0, '61-90d': 0, '91-120d': 0, '+120d': 0 }
          c.facturas.forEach(f => { agingCliente[f.bucket] += Number(f.saldo_pendiente) })
          const tieneVencido = c.facturas.some(f => f.dias_vencida > 0)

          return (
            <div key={c.clienteId} className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
              {/* Header cliente */}
              <div className="px-4 py-3 border-b border-zinc-800 flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-3">
                  <span className="font-semibold text-zinc-200">{c.nombre}</span>
                  {tieneVencido && <span className="text-[10px] bg-red-500/20 text-red-400 px-2 py-0.5 rounded-full">Con vencidos</span>}
                </div>
                <div className="flex items-center gap-4">
                  <span className="text-amber-400 font-bold">{fmtCOP(c.total_saldo)}</span>
                  <span className="text-xs text-zinc-600">{c.facturas.length} fact.</span>
                </div>
              </div>
              {/* Aging mini */}
              <div className="px-4 py-2 flex gap-4 flex-wrap border-b border-zinc-800/50">
                {BUCKETS.filter(b => agingCliente[b] > 0).map(b => (
                  <div key={b} className="text-xs">
                    <span className="text-zinc-600">{b}: </span>
                    <span className={BUCKET_COLORS[b]}>{fmtCOP(agingCliente[b])}</span>
                  </div>
                ))}
              </div>
              {/* Facturas del cliente */}
              <table className="w-full text-sm">
                <tbody className="divide-y divide-zinc-800/30">
                  {c.facturas.map(f => (
                    <tr key={f.id} className="hover:bg-zinc-800/20 transition-colors">
                      <td className="px-4 py-2.5 font-mono text-amber-400 text-xs w-32">{f.numero_factura}</td>
                      <td className="px-4 py-2.5 text-zinc-500 text-xs hidden md:table-cell">Emisión: {fmtFecha(f.fecha_emision)}</td>
                      <td className="px-4 py-2.5">
                        {f.fecha_vencimiento ? (
                          <span className={`text-xs ${BUCKET_COLORS[f.bucket]}`}>
                            Vence: {fmtFecha(f.fecha_vencimiento)}
                            {f.dias_vencida > 0 && ` (${f.dias_vencida}d vencida)`}
                          </span>
                        ) : <span className="text-xs text-zinc-700">Sin fecha vencimiento</span>}
                      </td>
                      <td className="px-4 py-2.5 text-right text-zinc-400 text-sm">{fmtCOP(Number(f.total_neto))}</td>
                      <td className="px-4 py-2.5 text-right font-semibold text-amber-300">{fmtCOP(Number(f.saldo_pendiente))}</td>
                      <td className="px-4 py-2.5 text-right">
                        <Link href={`/finanzas/facturas/${f.id}`}
                          className="text-xs text-zinc-500 hover:text-amber-400 transition-colors">
                          Ver →
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        })}
      </div>

      {rows.length === 0 && (
        <div className="text-center py-16 text-zinc-600">
          <p className="text-4xl mb-3">✅</p>
          <p className="font-medium text-zinc-400">Cartera en cero</p>
          <p className="text-sm mt-1">No hay facturas con saldo pendiente</p>
        </div>
      )}
    </div>
  )
}
