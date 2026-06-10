'use client'
import { useState, useMemo, useEffect, useTransition } from 'react'
import Link from 'next/link'
import type { OC } from '@/types/ordenes-compra'
import { eliminarOrdenCompraBorrador } from '@/app/actions'

const ESTADO_STYLES: Record<string, { badge: string; dot: string }> = {
  'Borrador':        { badge: 'bg-zinc-700 text-zinc-300 border-zinc-600',              dot: 'bg-zinc-400' },
  'Enviada':         { badge: 'bg-blue-500/20 text-blue-400 border-blue-500/30',       dot: 'bg-blue-400' },
  'Confirmada':      { badge: 'bg-purple-500/20 text-purple-400 border-purple-500/30', dot: 'bg-purple-400' },
  'En Tránsito':     { badge: 'bg-sky-500/20 text-sky-400 border-sky-500/30',          dot: 'bg-sky-400' },
  'Entrega Parcial': { badge: 'bg-amber-500/20 text-amber-400 border-amber-500/30',    dot: 'bg-amber-400' },
  'Recibida':        { badge: 'bg-green-500/20 text-green-400 border-green-500/30',    dot: 'bg-green-400' },
  'Cancelada':       { badge: 'bg-red-500/20 text-red-400 border-red-500/30',          dot: 'bg-red-400' },
}

const ESTADOS_ORDEN = ['Borrador', 'Enviada', 'Confirmada', 'En Tránsito', 'Entrega Parcial', 'Recibida', 'Cancelada']

function fmtFecha(d: string | null) {
  if (!d) return '—'
  const [y, m, day] = d.split('T')[0].split('-')
  return `${day}/${m}/${y}`
}

function diasLabel(fecha: string | null): { txt: string; color: string } {
  if (!fecha) return { txt: '—', color: 'text-zinc-500' }
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0)
  const dias = Math.floor((new Date(fecha).getTime() - hoy.getTime()) / 86400000)
  if (dias < 0)   return { txt: `Vencida (${Math.abs(dias)}d)`, color: 'text-red-400 font-bold' }
  if (dias === 0) return { txt: '¡Hoy!',                        color: 'text-red-400 font-bold' }
  if (dias <= 7)  return { txt: `${dias}d (Urgente)`,           color: 'text-red-400 font-semibold' }
  if (dias <= 14) return { txt: `${dias}d`,                     color: 'text-amber-400' }
  return              { txt: `${dias}d`,                        color: 'text-zinc-400' }
}

const fmtCOP = (v: number) =>
  new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(v)

export default function OrdenesCompraTabla({ ordenes: ordenesIniciales }: { ordenes: OC[] }) {
  const [filtroEstado, setFiltroEstado] = useState('Todos')
  const [busqueda, setBusqueda]         = useState('')
  const [trm, setTrm] = useState<{ usd: { rate: number }; eur: { rate: number } } | null>(null)
  const [ordenes, setOrdenes]           = useState<OC[]>(ordenesIniciales)
  const [confirmandoId, setConfirmandoId] = useState<string | null>(null)
  const [isPending, startTransition]    = useTransition()
  const [errorEliminar, setErrorEliminar] = useState<string | null>(null)

  useEffect(() => {
    fetch('/api/trm').then(r => r.json()).then(setTrm).catch(() => {})
  }, [])

  function handleEliminar(id: string) {
    setErrorEliminar(null)
    startTransition(async () => {
      try {
        await eliminarOrdenCompraBorrador(id)
        setOrdenes(prev => prev.filter(oc => oc.id !== id))
      } catch (err: any) {
        setErrorEliminar(err.message ?? 'Error al eliminar la OC')
      } finally {
        setConfirmandoId(null)
      }
    })
  }

  // ── Filtrado ──
  const filtradas = useMemo(() => ordenes.filter(oc => {
    if (filtroEstado !== 'Todos' && oc.estado !== filtroEstado) return false
    if (busqueda) {
      const q = busqueda.toLowerCase()
      return oc.numero_oc.toLowerCase().includes(q) || oc.proveedor.toLowerCase().includes(q)
    }
    return true
  }), [ordenes, filtroEstado, busqueda])

  // ── KPIs por estado ──
  const kpisPorEstado = useMemo(() => {
    return ESTADOS_ORDEN.map(estado => {
      const ocs = ordenes.filter(oc => oc.estado === estado)
      const totalCOP = ocs.reduce((s, oc) => {
        const val = oc.total_estimado ?? 0
        const moneda = oc.moneda ?? 'COP'
        if (moneda === 'COP') return s + val
        if (!trm) return s + val
        const rate = moneda === 'EUR' ? trm.eur.rate : trm.usd.rate
        return s + val * rate
      }, 0)
      const totalUSD = ocs.filter(oc => (oc.moneda ?? 'COP') === 'USD').reduce((s, oc) => s + (oc.total_estimado ?? 0), 0)
      const totalEUR = ocs.filter(oc => (oc.moneda ?? 'COP') === 'EUR').reduce((s, oc) => s + (oc.total_estimado ?? 0), 0)
      return { estado, count: ocs.length, totalCOP, totalUSD, totalEUR }
    }).filter(k => k.count > 0)
  }, [ordenes, trm])

  return (
    <div className="space-y-6">

      {/* ── KPIs por estado ── */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
        {kpisPorEstado.map(k => {
          const style = ESTADO_STYLES[k.estado] ?? ESTADO_STYLES['Borrador']
          return (
            <div key={k.estado} className="bg-zinc-950 border border-zinc-800 rounded-xl p-4">
              <div className="flex items-center gap-2 mb-3">
                <span className={`w-2 h-2 rounded-full ${style.dot}`} />
                <span className={`text-xs font-semibold px-2 py-0.5 rounded-full border ${style.badge}`}>
                  {k.estado}
                </span>
                <span className="text-zinc-600 text-xs ml-auto">{k.count} OC{k.count > 1 ? 's' : ''}</span>
              </div>
              <div className="space-y-1">
                {k.totalCOP > 0 && (
                  <p className="text-white font-mono font-bold text-sm">{fmtCOP(k.totalCOP)}</p>
                )}
                {k.totalUSD > 0 && (
                  <p className="text-blue-400 text-xs font-mono">
                    {k.totalUSD.toLocaleString('es-CO', { maximumFractionDigits: 0 })} USD
                  </p>
                )}
                {k.totalEUR > 0 && (
                  <p className="text-purple-400 text-xs font-mono">
                    {k.totalEUR.toLocaleString('es-CO', { maximumFractionDigits: 0 })} EUR
                  </p>
                )}
                {k.totalCOP === 0 && k.totalUSD === 0 && k.totalEUR === 0 && (
                  <p className="text-zinc-600 text-xs">Sin valor estimado</p>
                )}
              </div>
            </div>
          )
        })}
      </div>

      {/* ── Filtros ── */}
      <div className="flex flex-wrap gap-3 items-center">
        <input
          value={busqueda}
          onChange={e => setBusqueda(e.target.value)}
          placeholder="Buscar número OC o proveedor..."
          className="bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-amber-500 flex-1 min-w-[260px]"
        />
        <div className="flex gap-1 flex-wrap">
          {['Todos', ...ESTADOS_ORDEN].map(est => (
            <button key={est} onClick={() => setFiltroEstado(est)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                filtroEstado === est
                  ? 'bg-amber-500 text-black'
                  : 'bg-zinc-900 border border-zinc-700 text-zinc-400 hover:text-white'
              }`}>
              {est}
            </button>
          ))}
        </div>
        <span className="text-zinc-600 text-xs ml-auto">{filtradas.length} OC(s)</span>
      </div>

      {/* ── Error eliminar ── */}
      {errorEliminar && (
        <div className="px-4 py-3 rounded-lg text-sm font-medium bg-red-500/15 border border-red-500/30 text-red-400 flex items-center justify-between">
          <span>✗ {errorEliminar}</span>
          <button onClick={() => setErrorEliminar(null)} className="text-red-400 hover:text-red-300 ml-4">✕</button>
        </div>
      )}

      {/* ── Tabla ── */}
      {filtradas.length === 0 ? (
        <div className="bg-zinc-950 border border-zinc-800 rounded-xl py-16 text-center">
          <p className="text-zinc-500 text-lg">Sin órdenes de compra</p>
        </div>
      ) : (
        <div className="bg-zinc-950 border border-zinc-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-zinc-500 uppercase border-b border-zinc-800 bg-zinc-900/40">
                  <th className="text-left px-4 py-3">Número OC</th>
                  <th className="text-left px-4 py-3">Proveedor</th>
                  <th className="text-left px-4 py-3">FSMs asociadas</th>
                  <th className="text-center px-4 py-3">Líneas</th>
                  <th className="text-center px-4 py-3">Fecha Colocación OC</th>
                  <th className="text-center px-4 py-3">Días OC</th>
                  <th className="text-center px-4 py-3">% Llenado OC</th>
                  <th className="text-right px-4 py-3">Total estimado</th>
                  <th className="text-center px-4 py-3">Fecha Est. Entrega FSM</th>
                  <th className="text-center px-4 py-3">Estado</th>
                  <th className="text-center px-4 py-3">Acción</th>
                  <th className="text-center px-4 py-3">Eliminar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/60">
                {filtradas.map(oc => {
                  const pctOC = oc.cant_solicitada_total > 0
                    ? (oc.cant_recibida_total / oc.cant_solicitada_total) * 100
                    : 0
                  const dl    = diasLabel(oc.fecha_estimada_entrega)
                  const style = ESTADO_STYLES[oc.estado] ?? ESTADO_STYLES['Borrador']

                  return (
                    <tr key={oc.id} className="hover:bg-zinc-900/40 transition-colors">

                      {/* Número OC */}
                      <td className="px-4 py-3">
                        <Link href={`/operaciones/ordenes-compra/${oc.id}`}
                          className="font-mono text-amber-400 font-bold hover:text-amber-300 hover:underline transition-colors">
                          {oc.numero_oc}
                        </Link>
                      </td>

                      {/* Proveedor */}
                      <td className="px-4 py-3 text-zinc-300">{oc.proveedor}</td>

                      {/* FSMs asociadas */}
                      <td className="px-4 py-3">
                        {(oc.fsm_numeros ?? []).length === 0 ? (
                          <span className="text-zinc-600">—</span>
                        ) : (
                          <div className="flex flex-wrap gap-1">
                            {(oc.fsm_numeros ?? []).slice(0, 3).map(fsm => (
                              <span key={fsm}
                                className="font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded bg-zinc-800 border border-zinc-700 text-zinc-300">
                                {fsm}
                              </span>
                            ))}
                            {(oc.fsm_numeros ?? []).length > 3 && (
                              <span className="text-[10px] text-zinc-500 px-1.5 py-0.5 rounded bg-zinc-800 border border-zinc-700">
                                +{(oc.fsm_numeros ?? []).length - 3}
                              </span>
                            )}
                          </div>
                        )}
                      </td>

                      {/* Líneas */}
                      <td className="px-4 py-3 text-center">
                        <span className="bg-zinc-800 text-zinc-400 px-2 py-0.5 rounded-full text-[10px]">
                          {oc.total_lineas}
                        </span>
                      </td>

                      {/* Fecha Colocación OC */}
                      <td className="px-4 py-3 text-center text-zinc-300">
                        {fmtFecha(oc.fecha_creacion)}
                      </td>

                      {/* Días OC */}
                      <td className="px-4 py-3 text-center">
                        {(() => {
                          if (!oc.fecha_creacion) return '—'
                          const hoy = new Date(); hoy.setHours(0, 0, 0, 0)
                          const dias = Math.floor((hoy.getTime() - new Date(oc.fecha_creacion).getTime()) / 86400000)
                          return <span className="font-semibold text-zinc-300">{dias}</span>
                        })()}
                      </td>

                      {/* % Llenado OC */}
                      <td className="px-4 py-3 text-center">
                        <div className="flex items-center justify-center gap-2">
                          <div className="w-16 bg-zinc-800 rounded-full h-1.5 overflow-hidden">
                            <div
                              className={`h-full transition-all ${
                                pctOC >= 100 ? 'bg-green-500' : pctOC >= 50 ? 'bg-amber-500' : 'bg-red-500'
                              }`}
                              style={{ width: `${Math.min(pctOC, 100)}%` }}
                            />
                          </div>
                          <span className="text-[10px] text-zinc-400 w-8 text-right">{pctOC.toFixed(0)}%</span>
                        </div>
                      </td>

                      {/* Total estimado */}
                      <td className="px-4 py-3 text-right font-mono font-semibold text-amber-400">
                        {oc.total_estimado != null
                          ? `${oc.total_estimado.toLocaleString('es-CO', { maximumFractionDigits: 0 })} ${oc.moneda ?? 'COP'}`
                          : '—'
                        }
                      </td>

                      {/* Fecha Est. Entrega FSM */}
                      <td className="px-4 py-3 text-center">
                        <p className="text-zinc-300">{fmtFecha(oc.fecha_estimada_entrega)}</p>
                        <p className={`text-[10px] ${dl.color}`}>{dl.txt}</p>
                      </td>

                      {/* Estado */}
                      <td className="px-4 py-3 text-center">
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${style.badge}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${style.dot}`} />
                          {oc.estado}
                        </span>
                      </td>

                      {/* Acción */}
                      <td className="px-4 py-3 text-center">
                        <Link href={`/operaciones/ordenes-compra/${oc.id}`}
                          className="text-amber-400 hover:text-amber-300 hover:underline transition-colors font-semibold">
                          Ver →
                        </Link>
                      </td>

                      {/* Eliminar */}
                      <td className="px-4 py-3 text-center">
                        {oc.estado === 'Borrador' ? (
                          confirmandoId === oc.id ? (
                            <div className="flex items-center justify-center gap-1">
                              <button
                                onClick={() => handleEliminar(oc.id)}
                                disabled={isPending}
                                className="px-2 py-1 text-[10px] font-bold bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white rounded transition-colors"
                              >
                                {isPending ? '…' : 'Sí'}
                              </button>
                              <button
                                onClick={() => setConfirmandoId(null)}
                                disabled={isPending}
                                className="px-2 py-1 text-[10px] font-bold bg-zinc-700 hover:bg-zinc-600 disabled:opacity-50 text-zinc-300 rounded transition-colors"
                              >
                                No
                              </button>
                            </div>
                          ) : (
                            <button
                              onClick={() => setConfirmandoId(oc.id)}
                              title="Eliminar borrador"
                              className="text-zinc-600 hover:text-red-400 transition-colors"
                            >
                              <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <polyline points="3 6 5 6 21 6"/>
                                <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>
                                <path d="M10 11v6M14 11v6"/>
                                <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>
                              </svg>
                            </button>
                          )
                        ) : (
                          <span title="Solo se pueden eliminar borradores" className="text-zinc-800 cursor-not-allowed">
                            <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <polyline points="3 6 5 6 21 6"/>
                              <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>
                              <path d="M10 11v6M14 11v6"/>
                              <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>
                            </svg>
                          </span>
                        )}
                      </td>

                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
