'use client'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import {
  registrarVentaConsignacion,
  registrarDevolucionConsignacion,
  cambiarEstadoConsignacion,
} from '@/app/actions'

const fmtNum = (v: number) => v.toLocaleString('es-CO', { maximumFractionDigits: 2 })

type Linea = {
  id:                string
  referencia:        string
  descripcion:       string | null
  cantidad_enviada:  number
  cantidad_vendida:  number
  cantidad_devuelta: number
  precio_unitario:   number | null
  estado_linea:      string
}

type Props = {
  consignacionId:    string
  lineas:            Linea[]
  activa:            boolean
  soloAccionesEstado?: boolean
}

const ESTADO_LINEA: Record<string, string> = {
  Pendiente: 'text-zinc-500',
  Parcial:   'text-amber-400',
  Completa:  'text-green-400',
}

type Modal = { linea: Linea; accion: 'venta' | 'devolucion' }

export default function ConsignacionDetalleClient({ consignacionId, lineas, activa, soloAccionesEstado }: Props) {
  const [isPending, startTransition] = useTransition()
  const [error,    setError]    = useState<string | null>(null)
  const [modal,    setModal]    = useState<Modal | null>(null)
  const [cantidad, setCantidad] = useState('')
  const router = useRouter()

  function run(fn: () => Promise<void>) {
    setError(null)
    startTransition(async () => {
      try { await fn(); router.refresh() }
      catch (e: any) { setError(e.message) }
    })
  }

  /* ── Solo panel de acciones de estado ── */
  if (soloAccionesEstado) {
    return (
      <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-5 space-y-3">
        <h3 className="text-sm font-semibold text-white">Acciones</h3>
        {error && (
          <p className="text-red-400 text-xs bg-red-500/10 border border-red-500/20 px-3 py-2 rounded-lg">{error}</p>
        )}
        <button
          onClick={() => run(() => cambiarEstadoConsignacion(consignacionId, 'Liquidada'))}
          disabled={isPending}
          className="w-full py-2.5 text-sm font-bold bg-blue-500/20 hover:bg-blue-500/30 border border-blue-500/30 text-blue-400 rounded-xl transition-colors disabled:opacity-50"
        >
          {isPending ? 'Procesando…' : '✓ Liquidar consignación'}
        </button>
        <button
          onClick={() => run(() => cambiarEstadoConsignacion(consignacionId, 'Cerrada'))}
          disabled={isPending}
          className="w-full py-2.5 text-sm text-zinc-400 hover:text-zinc-300 border border-zinc-700 rounded-xl transition-colors disabled:opacity-50"
        >
          Cerrar sin liquidar
        </button>
        <p className="text-[10px] text-zinc-600">
          Liquidar registra que todos los valores han sido pagados/cobrados. Cerrar solo archiva la consignación.
        </p>
      </div>
    )
  }

  /* ── Tabla de líneas ── */
  return (
    <>
      <div className="bg-zinc-950 border border-zinc-800 rounded-2xl overflow-hidden">
        <div className="px-5 py-3 border-b border-zinc-800">
          <h2 className="text-sm font-semibold text-white">
            Líneas de producto
            <span className="ml-2 text-xs text-zinc-400 font-normal">{lineas.length} referencias</span>
          </h2>
        </div>
        {error && (
          <div className="px-4 py-2 bg-red-500/10 border-b border-red-500/20">
            <p className="text-red-400 text-xs">{error}</p>
          </div>
        )}
        <table className="w-full text-xs">
          <thead>
            <tr className="text-zinc-500 uppercase tracking-wider border-b border-zinc-800 bg-zinc-900/40">
              <th className="text-left px-4 py-3">Referencia</th>
              <th className="text-right px-3 py-3">Enviado</th>
              <th className="text-right px-3 py-3">Vendido</th>
              <th className="text-right px-3 py-3">Devuelto</th>
              <th className="text-right px-3 py-3">Pendiente</th>
              <th className="text-center px-3 py-3">Estado</th>
              {activa && <th className="px-4 py-3" />}
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800/50">
            {lineas.map(l => {
              const pendiente = l.cantidad_enviada - l.cantidad_vendida - l.cantidad_devuelta
              const pct = l.cantidad_enviada > 0
                ? Math.round(((l.cantidad_vendida + l.cantidad_devuelta) / l.cantidad_enviada) * 100)
                : 0
              return (
                <tr key={l.id} className="hover:bg-zinc-900/40 transition-colors">
                  <td className="px-4 py-2.5">
                    <p className="font-mono font-bold text-amber-400 text-[11px]">{l.referencia}</p>
                    {l.descripcion && (
                      <p className="text-[10px] text-zinc-500 truncate max-w-[160px]">{l.descripcion}</p>
                    )}
                    {/* mini progress */}
                    <div className="mt-1 w-16 h-0.5 bg-zinc-800 rounded-full overflow-hidden">
                      <div className="h-full bg-green-500/60 rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono text-zinc-300 tabular-nums">{fmtNum(l.cantidad_enviada)}</td>
                  <td className="px-3 py-2.5 text-right font-mono text-green-400 tabular-nums">{fmtNum(l.cantidad_vendida)}</td>
                  <td className="px-3 py-2.5 text-right font-mono text-zinc-400 tabular-nums">{fmtNum(l.cantidad_devuelta)}</td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                    <span className={pendiente > 0 ? 'text-amber-400' : 'text-zinc-600'}>{fmtNum(pendiente)}</span>
                  </td>
                  <td className="px-3 py-2.5 text-center">
                    <span className={`text-[10px] font-bold ${ESTADO_LINEA[l.estado_linea] ?? 'text-zinc-500'}`}>
                      {l.estado_linea}
                    </span>
                  </td>
                  {activa && (
                    <td className="px-4 py-2.5">
                      <div className="flex gap-1 justify-end">
                        <button
                          onClick={() => { setCantidad(''); setError(null); setModal({ linea: l, accion: 'venta' }) }}
                          disabled={isPending || pendiente <= 0}
                          className="px-2 py-1 text-[10px] font-bold bg-green-500/15 hover:bg-green-500/25 text-green-400 border border-green-500/30 rounded-lg transition-colors disabled:opacity-30"
                        >
                          Venta
                        </button>
                        <button
                          onClick={() => { setCantidad(''); setError(null); setModal({ linea: l, accion: 'devolucion' }) }}
                          disabled={isPending || pendiente <= 0}
                          className="px-2 py-1 text-[10px] font-bold bg-zinc-800 hover:bg-zinc-700 text-zinc-400 border border-zinc-700 rounded-lg transition-colors disabled:opacity-30"
                        >
                          Dev.
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {/* ── Modal venta / devolución ── */}
      {modal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="bg-zinc-900 border border-zinc-700 rounded-2xl w-full max-w-sm p-6 space-y-4">
            <h2 className={`text-base font-bold ${modal.accion === 'venta' ? 'text-green-400' : 'text-zinc-300'}`}>
              {modal.accion === 'venta' ? '✓ Registrar venta' : '↩ Registrar devolución'}
            </h2>
            <p className="text-zinc-400 text-sm">
              Referencia: <span className="font-mono text-amber-400">{modal.linea.referencia}</span>
            </p>

            {/* Resumen */}
            <div className="bg-zinc-800 rounded-xl p-3 text-xs space-y-1">
              <div className="flex justify-between">
                <span className="text-zinc-400">Enviado</span>
                <span className="font-mono">{fmtNum(modal.linea.cantidad_enviada)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Vendido</span>
                <span className="font-mono text-green-400">{fmtNum(modal.linea.cantidad_vendida)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Devuelto</span>
                <span className="font-mono">{fmtNum(modal.linea.cantidad_devuelta)}</span>
              </div>
              <div className="flex justify-between pt-1 border-t border-zinc-700">
                <span className="text-zinc-300 font-medium">Pendiente</span>
                <span className="font-mono text-amber-400 font-bold">
                  {fmtNum(modal.linea.cantidad_enviada - modal.linea.cantidad_vendida - modal.linea.cantidad_devuelta)}
                </span>
              </div>
            </div>

            <div>
              <label className="text-[10px] text-zinc-400 uppercase tracking-widest block mb-1">
                Cantidad a {modal.accion === 'venta' ? 'registrar como vendida' : 'devolver'}
              </label>
              <input
                type="number"
                value={cantidad}
                onChange={e => setCantidad(e.target.value)}
                min="0.01"
                step="0.01"
                autoFocus
                className="w-full px-3 py-2 bg-zinc-800 border border-zinc-600 rounded-lg text-sm text-white focus:outline-none focus:border-amber-500"
              />
            </div>

            {error && (
              <p className="text-red-400 text-xs bg-red-500/10 border border-red-500/20 px-3 py-2 rounded-lg">{error}</p>
            )}

            <div className="flex gap-2">
              <button onClick={() => setModal(null)} disabled={isPending}
                className="flex-1 py-2 text-sm text-zinc-400 border border-zinc-700 rounded-lg transition-colors">
                Cancelar
              </button>
              <button
                onClick={() => {
                  const cant = parseFloat(cantidad)
                  if (!cant || cant <= 0) { setError('Cantidad inválida'); return }
                  const fn = modal.accion === 'venta'
                    ? () => registrarVentaConsignacion({ detalle_id: modal.linea.id, consignacion_id: consignacionId, cantidad: cant })
                    : () => registrarDevolucionConsignacion({ detalle_id: modal.linea.id, consignacion_id: consignacionId, cantidad: cant })
                  run(async () => { await fn(); setModal(null) })
                }}
                disabled={isPending}
                className={`flex-1 py-2 text-sm font-bold rounded-lg transition-colors disabled:opacity-50 ${
                  modal.accion === 'venta'
                    ? 'bg-green-500 hover:bg-green-400 text-black'
                    : 'bg-zinc-700 hover:bg-zinc-600 text-white'
                }`}
              >
                {isPending ? 'Guardando…' : 'Confirmar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
