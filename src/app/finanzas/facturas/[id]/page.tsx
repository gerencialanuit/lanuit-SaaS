import { supabase } from '@/lib/supabase'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import FacturaAccionesClient from '@/components/FacturaAccionesClient'
export const revalidate = 0

function fmtCOP(n: number) {
  return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(n)
}
function fmtFecha(s: string | null) {
  if (!s) return '—'
  return new Date(s).toLocaleDateString('es-CO', { day: '2-digit', month: 'long', year: 'numeric' })
}

const ESTADO_STYLES: Record<string, string> = {
  Borrador:             'bg-zinc-800 text-zinc-400',
  Emitida:              'bg-blue-500/20 text-blue-300',
  'Parcialmente Pagada':'bg-amber-500/20 text-amber-300',
  Pagada:               'bg-emerald-500/20 text-emerald-400',
  Vencida:              'bg-red-500/20 text-red-400',
  Anulada:              'bg-zinc-800 text-zinc-600',
}

export default async function FacturaDetallePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params

  // ── Factura ──
  const { data: factura } = await supabase
    .from('facturas')
    .select('*')
    .eq('id', id)
    .single()
  if (!factura) notFound()

  // ── Detalle de líneas ──
  const { data: lineas } = await supabase
    .from('facturas_detalle')
    .select('*')
    .eq('factura_id', id)
    .order('orden', { ascending: true })

  // ── Cuotas ──
  const { data: cuotas } = await supabase
    .from('facturas_cuotas')
    .select('*')
    .eq('factura_id', id)
    .order('numero_cuota', { ascending: true })

  // ── Anticipos aplicados ──
  const { data: anticipos } = await supabase
    .from('facturas_anticipos')
    .select('id, monto, descripcion, fecha_aplicacion')
    .eq('factura_id', id)
    .order('fecha_aplicacion', { ascending: true })

  // ── Pagos recibidos ──
  const { data: pagosFactura } = await supabase
    .from('pagos_facturas')
    .select('id, monto_aplicado, rte_fuente_cert, rte_iva_cert, rte_ica_cert, created_at, pago_id')
    .eq('factura_id', id)
    .order('created_at', { ascending: true })

  let pagosInfo: { numero_pago: string; fecha: string; metodo: string; monto: number; rtes: number }[] = []
  if (pagosFactura && pagosFactura.length > 0) {
    const pagoIds = pagosFactura.map(p => p.pago_id)
    const { data: pagosData } = await supabase
      .from('pagos')
      .select('id, numero_pago, fecha_pago, metodo_pago')
      .in('id', pagoIds)
    const pagoMap = Object.fromEntries((pagosData ?? []).map(p => [p.id, p]))
    pagosInfo = pagosFactura.map(pf => {
      const p = pagoMap[pf.pago_id] ?? {}
      return {
        numero_pago: p.numero_pago ?? '—',
        fecha: p.fecha_pago ?? '',
        metodo: p.metodo_pago ?? '—',
        monto: Number(pf.monto_aplicado),
        rtes: Number(pf.rte_fuente_cert) + Number(pf.rte_iva_cert) + Number(pf.rte_ica_cert),
      }
    })
  }

  // ── Notas crédito / débito ──
  const [{ data: notasCredito }, { data: notasDebito }] = await Promise.all([
    supabase.from('notas_credito').select('id, numero_nota, motivo, valor, estado, created_at').eq('factura_id', id),
    supabase.from('notas_debito').select('id, numero_nota, motivo, valor, estado, created_at').eq('factura_id', id),
  ])

  // ── Cliente ──
  let clienteNombre = 'Sin cliente'
  let clienteNit    = ''
  if (factura.cliente_id) {
    const { data: cli } = await supabase.from('terceros').select('nombre, nit').eq('id', factura.cliente_id).single()
    if (cli) { clienteNombre = cli.nombre; clienteNit = cli.nit ?? '' }
  }

  // ── Cotización origen ──
  let numCot = ''
  if (factura.cotizacion_id) {
    const { data: cot } = await supabase.from('cotizaciones').select('numero_cotizacion').eq('id', factura.cotizacion_id).single()
    numCot = cot?.numero_cotizacion ?? ''
  }

  const hoy = new Date()
  const venc = factura.fecha_vencimiento ? new Date(factura.fecha_vencimiento) : null
  const diasVenc = venc ? Math.floor((hoy.getTime() - venc.getTime()) / (1000 * 60 * 60 * 24)) : null
  const pct = Number(factura.total_neto) > 0
    ? Math.round(((Number(factura.total_pagado) + Number(factura.anticipos_aplicados)) / Number(factura.total_neto)) * 100)
    : 0

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-sm text-zinc-500">
        <Link href="/finanzas/facturas" className="hover:text-amber-400 transition-colors">Facturas</Link>
        <span>›</span>
        <span className="text-amber-400 font-mono">{factura.numero_factura}</span>
      </div>

      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-3xl font-black font-mono text-white">{factura.numero_factura}</h1>
            <span className={`px-3 py-1 rounded-full text-xs font-semibold ${ESTADO_STYLES[factura.estado] ?? ''}`}>
              {factura.estado}
            </span>
            {factura.moneda_origen !== 'COP' && (
              <span className="px-2 py-0.5 bg-purple-500/20 text-purple-300 rounded text-xs">
                {factura.moneda_origen} → COP @ {Number(factura.trm_aplicada).toLocaleString('es-CO')}
              </span>
            )}
          </div>
          <p className="text-zinc-400 mt-1">{clienteNombre} {clienteNit && <span className="text-zinc-600 text-sm">· NIT {clienteNit}</span>}</p>
          {numCot && (
            <p className="text-zinc-600 text-xs mt-0.5">
              Cotización: <Link href={`/ventas/cotizaciones`} className="text-zinc-400 hover:text-amber-400">{numCot}</Link>
            </p>
          )}
        </div>
        {/* Acciones client-side */}
        <div className="flex items-center gap-2 flex-wrap">
          <a
            href={`/api/print/factura/${factura.id}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs rounded-lg transition-colors"
          >
            🖨️ PDF
          </a>
          <FacturaAccionesClient
            facturaId={id}
            clienteId={factura.cliente_id ?? ''}
            estado={factura.estado}
            saldoPendiente={Number(factura.saldo_pendiente)}
            totalNeto={Number(factura.total_neto)}
          />
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Factura',   value: fmtCOP(Number(factura.total_neto)),          color: 'text-white' },
          { label: 'Cobrado',         value: fmtCOP(Number(factura.total_pagado) + Number(factura.anticipos_aplicados)), color: 'text-emerald-400' },
          { label: 'Saldo Pendiente', value: fmtCOP(Number(factura.saldo_pendiente)),     color: Number(factura.saldo_pendiente) > 0 ? 'text-amber-400' : 'text-emerald-400' },
          { label: 'Recaudo',         value: `${pct}%`,                                   color: pct >= 100 ? 'text-emerald-400' : pct >= 50 ? 'text-amber-400' : 'text-red-400' },
        ].map(k => (
          <div key={k.label} className="bg-zinc-900 border border-zinc-800 rounded-xl p-4">
            <p className="text-xs text-zinc-500 mb-1">{k.label}</p>
            <p className={`text-xl font-bold ${k.color}`}>{k.value}</p>
          </div>
        ))}
      </div>

      {/* Barra progreso recaudo */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4">
        <div className="flex justify-between text-xs text-zinc-500 mb-1.5">
          <span>Recaudo</span>
          <span>{pct}%</span>
        </div>
        <div className="h-2 bg-zinc-800 rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all ${pct >= 100 ? 'bg-emerald-500' : pct >= 50 ? 'bg-amber-500' : 'bg-red-500'}`}
            style={{ width: `${Math.min(pct, 100)}%` }}
          />
        </div>
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        {/* Columna izquierda (2/3) */}
        <div className="lg:col-span-2 space-y-6">

          {/* Líneas */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-zinc-800">
              <h2 className="text-sm font-semibold text-zinc-300">Líneas de factura</h2>
            </div>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-zinc-500 text-xs border-b border-zinc-800">
                  <th className="text-left px-4 py-2">Descripción</th>
                  <th className="text-right px-4 py-2">Cant.</th>
                  <th className="text-right px-4 py-2">P. Unit.</th>
                  <th className="text-right px-4 py-2">IVA</th>
                  <th className="text-right px-4 py-2">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/50">
                {(lineas ?? []).map(l => (
                  <tr key={l.id} className="hover:bg-zinc-800/20">
                    <td className="px-4 py-2.5">
                      <p className="text-zinc-200">{l.descripcion}</p>
                      {l.referencia && <p className="text-xs text-zinc-500">{l.referencia}</p>}
                    </td>
                    <td className="px-4 py-2.5 text-right text-zinc-400">{Number(l.cantidad).toLocaleString('es-CO')}</td>
                    <td className="px-4 py-2.5 text-right text-zinc-400">{fmtCOP(Number(l.precio_unitario))}</td>
                    <td className="px-4 py-2.5 text-right text-zinc-500 text-xs">{Number(l.iva_pct)}%</td>
                    <td className="px-4 py-2.5 text-right text-zinc-200 font-medium">{fmtCOP(Number(l.total_linea))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {/* Totales */}
            <div className="border-t border-zinc-800 px-4 py-3 space-y-1 text-sm">
              <div className="flex justify-between text-zinc-500">
                <span>Subtotal</span><span>{fmtCOP(Number(factura.subtotal))}</span>
              </div>
              {Number(factura.descuento_valor) > 0 && (
                <div className="flex justify-between text-zinc-500">
                  <span>Descuento ({Number(factura.descuento_pct)}%)</span>
                  <span className="text-red-400">− {fmtCOP(Number(factura.descuento_valor))}</span>
                </div>
              )}
              <div className="flex justify-between text-zinc-500">
                <span>IVA ({Number(factura.iva_pct)}%)</span><span>{fmtCOP(Number(factura.iva_valor))}</span>
              </div>
              {Number(factura.total_retenciones) > 0 && (
                <>
                  {Number(factura.rte_fuente) > 0 && <div className="flex justify-between text-zinc-500 text-xs"><span>RteFuente</span><span className="text-orange-400">− {fmtCOP(Number(factura.rte_fuente))}</span></div>}
                  {Number(factura.rte_iva) > 0 && <div className="flex justify-between text-zinc-500 text-xs"><span>RteIVA</span><span className="text-orange-400">− {fmtCOP(Number(factura.rte_iva))}</span></div>}
                  {Number(factura.rte_ica) > 0 && <div className="flex justify-between text-zinc-500 text-xs"><span>RteICA</span><span className="text-orange-400">− {fmtCOP(Number(factura.rte_ica))}</span></div>}
                </>
              )}
              <div className="flex justify-between text-white font-bold text-base pt-1 border-t border-zinc-800">
                <span>Total Neto</span><span>{fmtCOP(Number(factura.total_neto))}</span>
              </div>
            </div>
          </div>

          {/* Cuotas */}
          {cuotas && cuotas.length > 0 && (
            <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-zinc-800">
                <h2 className="text-sm font-semibold text-zinc-300">Plan de pagos</h2>
              </div>
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-zinc-500 text-xs border-b border-zinc-800">
                    <th className="text-left px-4 py-2">Cuota</th>
                    <th className="text-left px-4 py-2">Vencimiento</th>
                    <th className="text-right px-4 py-2">Valor</th>
                    <th className="text-right px-4 py-2">Pagado</th>
                    <th className="text-right px-4 py-2">Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/50">
                  {cuotas.map(c => {
                    const cuotaVenc = new Date(c.fecha_vencimiento)
                    const cuotaDias = Math.floor((hoy.getTime() - cuotaVenc.getTime()) / (1000 * 60 * 60 * 24))
                    return (
                      <tr key={c.id} className="hover:bg-zinc-800/20">
                        <td className="px-4 py-2.5 text-zinc-400">Cuota {c.numero_cuota}</td>
                        <td className="px-4 py-2.5">
                          <span className={c.estado === 'Vencida' ? 'text-red-400' : c.estado === 'Pagada' ? 'text-emerald-400' : cuotaDias > -7 ? 'text-amber-400' : 'text-zinc-400'}>
                            {fmtFecha(c.fecha_vencimiento)}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-right text-zinc-300">{fmtCOP(Number(c.valor))}</td>
                        <td className="px-4 py-2.5 text-right text-zinc-500">{fmtCOP(Number(c.valor_pagado))}</td>
                        <td className="px-4 py-2.5 text-right">
                          <span className={`text-xs px-2 py-0.5 rounded-full ${
                            c.estado === 'Pagada' ? 'bg-emerald-500/20 text-emerald-400' :
                            c.estado === 'Vencida' ? 'bg-red-500/20 text-red-400' :
                            c.estado === 'Parcial' ? 'bg-amber-500/20 text-amber-400' :
                            'bg-zinc-800 text-zinc-400'
                          }`}>{c.estado}</span>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Historial de pagos + anticipos */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-zinc-800">
              <h2 className="text-sm font-semibold text-zinc-300">Historial de cobros</h2>
            </div>
            <div className="divide-y divide-zinc-800/50">
              {/* Anticipos */}
              {(anticipos ?? []).map(a => (
                <div key={a.id} className="px-4 py-3 flex items-center justify-between">
                  <div>
                    <p className="text-sm text-zinc-300">{a.descripcion ?? 'Anticipo'}</p>
                    <p className="text-xs text-zinc-500">{fmtFecha(a.fecha_aplicacion)} · Pre-factura</p>
                  </div>
                  <span className="text-emerald-400 font-medium">{fmtCOP(Number(a.monto))}</span>
                </div>
              ))}
              {/* Pagos post-factura */}
              {pagosInfo.map((p, i) => (
                <div key={i} className="px-4 py-3 flex items-center justify-between">
                  <div>
                    <p className="text-sm text-zinc-300 font-mono">{p.numero_pago}</p>
                    <p className="text-xs text-zinc-500">{fmtFecha(p.fecha)} · {p.metodo}
                      {p.rtes > 0 && <span className="ml-1 text-orange-400">(incl. ret. {fmtCOP(p.rtes)})</span>}
                    </p>
                  </div>
                  <span className="text-emerald-400 font-medium">{fmtCOP(p.monto)}</span>
                </div>
              ))}
              {(anticipos ?? []).length === 0 && pagosInfo.length === 0 && (
                <p className="px-4 py-6 text-center text-zinc-600 text-sm">Sin cobros registrados</p>
              )}
            </div>
          </div>

          {/* Notas C/D */}
          {((notasCredito ?? []).length > 0 || (notasDebito ?? []).length > 0) && (
            <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-zinc-800">
                <h2 className="text-sm font-semibold text-zinc-300">Notas crédito / débito</h2>
              </div>
              <div className="divide-y divide-zinc-800/50">
                {(notasCredito ?? []).map(n => (
                  <div key={n.id} className="px-4 py-3 flex items-center justify-between">
                    <div>
                      <p className="text-sm text-zinc-300 font-mono">{n.numero_nota} <span className="text-xs text-zinc-500 font-sans">· {n.motivo}</span></p>
                      <p className="text-xs text-zinc-500">{fmtFecha(n.created_at)} · <span className="text-blue-400">Nota Crédito</span></p>
                    </div>
                    <span className="text-blue-400 font-medium">− {fmtCOP(Number(n.valor))}</span>
                  </div>
                ))}
                {(notasDebito ?? []).map(n => (
                  <div key={n.id} className="px-4 py-3 flex items-center justify-between">
                    <div>
                      <p className="text-sm text-zinc-300 font-mono">{n.numero_nota} <span className="text-xs text-zinc-500 font-sans">· {n.motivo}</span></p>
                      <p className="text-xs text-zinc-500">{fmtFecha(n.created_at)} · <span className="text-orange-400">Nota Débito</span></p>
                    </div>
                    <span className="text-orange-400 font-medium">+ {fmtCOP(Number(n.valor))}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Columna derecha (1/3) */}
        <div className="space-y-4">
          {/* Info factura */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 space-y-3 text-sm">
            <h3 className="font-semibold text-zinc-300 text-xs uppercase tracking-wider mb-3">Información</h3>
            {[
              { label: 'Emisión',       value: fmtFecha(factura.fecha_emision) },
              { label: 'Vencimiento',   value: venc ? (
                <span className={diasVenc !== null && diasVenc > 0 ? 'text-red-400' : 'text-zinc-300'}>
                  {fmtFecha(factura.fecha_vencimiento)}
                  {diasVenc !== null && diasVenc > 0 && ` (${diasVenc}d vencida)`}
                </span>
              ) : '—' },
              { label: 'Comercial',     value: factura.comercial ?? '—' },
              { label: 'Cond. de Pago', value: factura.condiciones_pago ?? '—' },
            ].map(r => (
              <div key={r.label} className="flex justify-between gap-2">
                <span className="text-zinc-500 shrink-0">{r.label}</span>
                <span className="text-zinc-300 text-right">{r.value}</span>
              </div>
            ))}
          </div>

          {/* Retenciones */}
          {Number(factura.total_retenciones) > 0 && (
            <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 text-sm">
              <h3 className="font-semibold text-zinc-300 text-xs uppercase tracking-wider mb-3">Retenciones aplicadas</h3>
              <div className="space-y-2">
                {Number(factura.rte_fuente) > 0 && <div className="flex justify-between"><span className="text-zinc-500">RteFuente</span><span className="text-orange-400">{fmtCOP(Number(factura.rte_fuente))}</span></div>}
                {Number(factura.rte_iva) > 0 && <div className="flex justify-between"><span className="text-zinc-500">RteIVA</span><span className="text-orange-400">{fmtCOP(Number(factura.rte_iva))}</span></div>}
                {Number(factura.rte_ica) > 0 && <div className="flex justify-between"><span className="text-zinc-500">RteICA</span><span className="text-orange-400">{fmtCOP(Number(factura.rte_ica))}</span></div>}
                <div className="flex justify-between border-t border-zinc-800 pt-2 font-medium">
                  <span className="text-zinc-400">Total retenciones</span>
                  <span className="text-orange-400">{fmtCOP(Number(factura.total_retenciones))}</span>
                </div>
              </div>
            </div>
          )}

          {/* Observaciones */}
          {factura.observaciones && (
            <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 text-sm">
              <h3 className="font-semibold text-zinc-300 text-xs uppercase tracking-wider mb-2">Observaciones</h3>
              <p className="text-zinc-400 text-sm leading-relaxed">{factura.observaciones}</p>
            </div>
          )}

          {/* DIAN (bases para Fase 12) */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 text-sm">
            <h3 className="font-semibold text-zinc-300 text-xs uppercase tracking-wider mb-3">Facturación Electrónica</h3>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-zinc-500">N° DIAN</span>
                <span className="text-zinc-600">{factura.numero_dian ?? 'Pendiente (Fase 12)'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">CUFE</span>
                <span className="text-zinc-600 truncate max-w-[120px]">{factura.cufe ?? '—'}</span>
              </div>
            </div>
            <p className="text-[10px] text-zinc-700 mt-3">La integración con DIAN se habilitará en Fase 12</p>
          </div>
        </div>
      </div>
    </div>
  )
}
