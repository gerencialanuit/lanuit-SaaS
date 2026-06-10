'use client'
import { useState, useTransition } from 'react'
import { actualizarEstadoDevolucion } from '@/app/actions'

type Props = {
  devolucionId: string
}

export default function AccionesDevolucion({ devolucionId }: Props) {
  const [isPending, startTransition] = useTransition()
  const [error,   setError]   = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  // Recepción
  const [showRecibir,     setShowRecibir]     = useState(false)
  const [recibidoPor,     setRecibidoPor]     = useState('')
  const [fechaRecepcion,  setFechaRecepcion]  = useState('')
  const [obsRecepcion,    setObsRecepcion]    = useState('')

  // Cancelar
  const [showCancelar, setShowCancelar] = useState(false)

  function run(fn: () => Promise<void>, msg: string) {
    setError(null); setSuccess(null)
    startTransition(async () => {
      try { await fn(); setSuccess(msg) }
      catch (e: any) { setError(e.message ?? 'Error inesperado') }
    })
  }

  return (
    <div className="space-y-4">
      {error   && <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">{error}</p>}
      {success && <p className="text-xs text-green-400 bg-green-500/10 border border-green-500/20 rounded-lg px-3 py-2">✓ {success}</p>}

      {/* ── CONFIRMAR RECEPCIÓN ─────────────────────────────────────── */}
      <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-white">Recepción en bodega</h3>
          {!showRecibir && (
            <button onClick={() => setShowRecibir(true)}
              className="text-xs text-green-400 hover:text-green-300 font-semibold transition-colors">
              + Registrar
            </button>
          )}
        </div>

        {!showRecibir && (
          <p className="text-xs text-zinc-600">Confirma cuando la mercancía llegue al almacén.</p>
        )}

        {showRecibir && (
          <div className="space-y-3">
            <div>
              <label className="text-[10px] text-zinc-500 uppercase tracking-widest">Recibido por *</label>
              <input
                value={recibidoPor}
                onChange={e => setRecibidoPor(e.target.value)}
                placeholder="Nombre del bodeguero"
                className="w-full mt-1 px-3 py-1.5 bg-zinc-900 border border-zinc-700 rounded-lg text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-zinc-500"
              />
            </div>
            <div>
              <label className="text-[10px] text-zinc-500 uppercase tracking-widest">Fecha de recepción</label>
              <input
                type="date"
                value={fechaRecepcion}
                onChange={e => setFechaRecepcion(e.target.value)}
                className="w-full mt-1 px-3 py-1.5 bg-zinc-900 border border-zinc-700 rounded-lg text-sm text-white focus:outline-none focus:border-zinc-500"
              />
            </div>
            <div>
              <label className="text-[10px] text-zinc-500 uppercase tracking-widest">Observaciones</label>
              <textarea
                value={obsRecepcion}
                onChange={e => setObsRecepcion(e.target.value)}
                rows={2}
                className="w-full mt-1 px-3 py-1.5 bg-zinc-900 border border-zinc-700 rounded-lg text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-zinc-500 resize-none"
              />
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => {
                  if (!recibidoPor.trim()) { setError('Quien recibe es requerido'); return }
                  run(
                    () => actualizarEstadoDevolucion({
                      devolucion_id:        devolucionId,
                      nuevo_estado:         'Recibida',
                      recibido_por:         recibidoPor,
                      fecha_recepcion_real:  fechaRecepcion || undefined,
                      observaciones:        obsRecepcion || undefined,
                    }),
                    'Recepción confirmada. Inventario actualizado.'
                  )
                  setShowRecibir(false)
                }}
                disabled={isPending}
                className="flex-1 py-2.5 rounded-xl bg-green-600 hover:bg-green-500 disabled:opacity-50 text-white text-xs font-bold transition-colors"
              >
                {isPending ? '…' : '✓ Confirmar Recepción'}
              </button>
              <button onClick={() => setShowRecibir(false)}
                className="px-4 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-400 text-xs transition-colors">
                Cancelar
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ── CANCELAR ────────────────────────────────────────────────── */}
      <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-white">Cancelar devolución</h3>
          {!showCancelar && (
            <button onClick={() => setShowCancelar(true)}
              className="text-xs text-red-400 hover:text-red-300 transition-colors">
              Cancelar
            </button>
          )}
        </div>

        {showCancelar && (
          <div className="space-y-2">
            <p className="text-xs text-zinc-500">
              Al cancelar, la devolución queda anulada pero los movimientos de inventario ya registrados se mantienen.
            </p>
            <div className="flex gap-2">
              <button
                onClick={() => {
                  run(
                    () => actualizarEstadoDevolucion({ devolucion_id: devolucionId, nuevo_estado: 'Cancelada' }),
                    'Devolución cancelada.'
                  )
                  setShowCancelar(false)
                }}
                disabled={isPending}
                className="flex-1 py-2 rounded-xl bg-red-900 hover:bg-red-800 disabled:opacity-50 text-red-300 text-xs font-semibold transition-colors"
              >
                {isPending ? '…' : 'Confirmar cancelación'}
              </button>
              <button onClick={() => setShowCancelar(false)}
                className="px-4 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-400 text-xs transition-colors">
                Volver
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
