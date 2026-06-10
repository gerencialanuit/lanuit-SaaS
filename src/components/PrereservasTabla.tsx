'use client'
import { useState, useTransition } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { confirmarPrereserva, liberarPrereservaIndividual, liberarTodasPrereservasCotizacion } from '@/app/actions'

export type PreReserva = {
  id:                string
  cotizacion_id:     string
  cotizacion_numero: string | null
  referencia:        string
  cantidad:          number
  estado:            string
  created_at:        string
  motivo?:           string | null
  cotizacion?: {
    numero_cotizacion:  string | null
    nombre_proyecto:    string | null
    comercial_solicita: string | null
    cliente?: { nombre: string } | null
  } | null
}

function diasDesde(iso: string): number {
  const ms = Date.now() - new Date(iso).getTime()
  return Math.floor(ms / (1000 * 60 * 60 * 24))
}

function fmtDate(d: string | null) {
  if (!d) return '—'
  return new Date(d).toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' })
}

export default function PrereservasTabla({ prereservas }: { prereservas: PreReserva[] }) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [confirmAprobar,   setConfirmAprobar]   = useState<string | null>(null)
  const [confirmRechazar,  setConfirmRechazar]  = useState<string | null>(null)
  const [confirmCot,       setConfirmCot]       = useState<string | null>(null)
  const [confirmCotNum,    setConfirmCotNum]    = useState('')
  // Para mostrar referencia en modales
  const [modalRef,         setModalRef]         = useState('')

  const activas = prereservas.filter(p => p.estado === 'ACTIVA')
  const cotizacionesUnicas = new Set(activas.map(p => p.cotizacion_id)).size

  function handleAprobar(id: string, ref: string) {
    setConfirmAprobar(id)
    setModalRef(ref)
  }

  function handleRechazar(id: string, ref: string) {
    setConfirmRechazar(id)
    setModalRef(ref)
  }

  function doAprobar(id: string) {
    startTransition(async () => {
      await confirmarPrereserva(id)
      setConfirmAprobar(null)
      router.refresh()
    })
  }

  function doRechazar(id: string) {
    startTransition(async () => {
      await liberarPrereservaIndividual(id)
      setConfirmRechazar(null)
      router.refresh()
    })
  }

  function doLiberarTodas(cotId: string) {
    startTransition(async () => {
      await liberarTodasPrereservasCotizacion(cotId)
      setConfirmCot(null)
      router.refresh()
    })
  }

  return (
    <div className="space-y-4">
      {/* KPIs */}
      <div className="grid grid-cols-3 gap-3">
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl px-4 py-3">
          <p className="text-[11px] text-zinc-500 uppercase tracking-wider font-medium">P-Reservas activas</p>
          <p className="text-2xl font-bold font-mono mt-0.5 text-violet-400">{activas.length}</p>
        </div>
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl px-4 py-3">
          <p className="text-[11px] text-zinc-500 uppercase tracking-wider font-medium">Cotizaciones involucradas</p>
          <p className="text-2xl font-bold font-mono mt-0.5 text-amber-400">{cotizacionesUnicas}</p>
        </div>
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl px-4 py-3">
          <p className="text-[11px] text-zinc-500 uppercase tracking-wider font-medium">Unidades bloqueadas</p>
          <p className="text-2xl font-bold font-mono mt-0.5 text-white">
            {activas.reduce((s, p) => s + Number(p.cantidad), 0).toLocaleString()}
          </p>
        </div>
      </div>

      {/* Leyenda */}
      <div className="flex items-center gap-4 text-xs text-zinc-500 bg-zinc-950 border border-zinc-800/50 rounded-lg px-4 py-2.5">
        <span>
          <span className="font-semibold text-green-400">✅ Aprobar</span> confirma la p-reserva (estado CONFIRMADA, sigue bloqueando inventario).
        </span>
        <span>·</span>
        <span>
          <span className="font-semibold text-red-400">✕ Rechazar</span> libera la p-reserva y devuelve el stock al disponible.
        </span>
      </div>

      {/* Tabla */}
      {activas.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center bg-zinc-950 rounded-xl border border-zinc-800">
          <div className="text-5xl mb-4">🔒</div>
          <p className="text-zinc-400 font-semibold">Sin pre-reservas activas</p>
          <p className="text-zinc-600 text-sm mt-1">Las p-reservas se crean automáticamente cuando una cotización pasa a estado Enviada o superior.</p>
        </div>
      ) : (
        <div className="bg-zinc-950 rounded-xl border border-zinc-800 overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-zinc-800 bg-zinc-900/80">
                {['N° Cotización', 'Cliente', 'Proyecto', 'Comercial', 'Referencia', 'Cantidad', 'Estado', 'Días en P-Res.', 'Desde', 'Motivo', 'Acción', 'Acción Liberar'].map(h => (
                  <th key={h} className="px-4 py-3 text-[11px] text-zinc-500 font-semibold uppercase tracking-wider whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/50">
              {activas.map(p => {
                const cot       = p.cotizacion
                const cotNumero = cot?.numero_cotizacion   ?? p.cotizacion_numero ?? '—'
                const cliente   = cot?.cliente?.nombre     ?? '—'
                const proyecto  = cot?.nombre_proyecto     ?? '—'
                const comercial = cot?.comercial_solicita  ?? '—'
                const dias      = diasDesde(p.created_at)
                const esConfirmada = p.estado === 'CONFIRMADA'

                return (
                  <tr key={p.id} className="hover:bg-zinc-900/40 transition-colors group">
                    <td className="px-4 py-3 whitespace-nowrap">
                      <Link href={`/ventas/cotizaciones/${p.cotizacion_id}`}
                        className="font-mono text-xs font-bold text-amber-400 hover:text-amber-300 hover:underline underline-offset-2 transition-colors">
                        {cotNumero}
                      </Link>
                    </td>
                    <td className="px-4 py-3 max-w-[140px]">
                      <p className="text-zinc-200 text-sm font-medium truncate" title={cliente}>{cliente}</p>
                    </td>
                    <td className="px-4 py-3 max-w-[160px]">
                      <p className="text-zinc-400 text-xs truncate" title={proyecto}>{proyecto}</p>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <p className="text-zinc-400 text-xs">{comercial}</p>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <Link href={`/productos/${encodeURIComponent(p.referencia)}`}
                        className="font-mono text-xs text-violet-400 hover:text-violet-300 hover:underline underline-offset-2 transition-colors">
                        {p.referencia}
                      </Link>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="text-white font-semibold font-mono text-sm">{Number(p.cantidad).toLocaleString()}</span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {esConfirmada ? (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-green-500/15 text-green-400 border border-green-500/30">
                          CONFIRMADA
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-violet-500/15 text-violet-400 border border-violet-500/30">
                          ACTIVA
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-bold border ${
                        dias >= 30 ? 'bg-red-500/15 text-red-400 border-red-500/30' :
                        dias >= 15 ? 'bg-amber-500/15 text-amber-400 border-amber-500/30' :
                        'bg-zinc-800 text-zinc-400 border-zinc-700'
                      }`}>
                        {dias}d
                      </span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="text-zinc-500 text-xs">{fmtDate(p.created_at)}</span>
                    </td>
                    {/* Motivo */}
                    <td className="px-4 py-3 max-w-[180px]">
                      {p.motivo ? (
                        <p className="text-zinc-400 text-xs truncate" title={p.motivo}>{p.motivo}</p>
                      ) : (
                        <span className="text-zinc-700 text-xs">—</span>
                      )}
                    </td>
                    {/* Acción */}
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        {!esConfirmada ? (
                          <button
                            onClick={() => handleAprobar(p.id, p.referencia)}
                            disabled={pending}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-green-600 hover:bg-green-500 text-white text-xs font-semibold transition-colors disabled:opacity-50 whitespace-nowrap">
                            {pending ? '…' : '✅ Aceptar'}
                          </button>
                        ) : (
                          <span className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-green-600/20 text-green-400 text-xs font-semibold whitespace-nowrap border border-green-600/30">
                            ✅ Aceptada
                          </span>
                        )}
                        <button
                          onClick={() => handleRechazar(p.id, p.referencia)}
                          disabled={pending}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600/80 hover:bg-red-600 text-white text-xs font-semibold transition-colors disabled:opacity-50 whitespace-nowrap">
                          {pending ? '…' : '✕ Rechazar'}
                        </button>
                      </div>
                    </td>
                    {/* Acción Liberar */}
                    <td className="px-4 py-3">
                      <button
                        onClick={() => handleRechazar(p.id, p.referencia)}
                        disabled={pending}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-700 hover:bg-red-600/80 text-zinc-300 hover:text-white text-xs font-semibold transition-colors disabled:opacity-50 whitespace-nowrap border border-zinc-600 hover:border-red-600/50">
                        {pending ? '…' : '🔓 Liberar'}
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* También: opción de liberar toda una cotización desde el footer */}
      {activas.length > 0 && (
        <div className="flex justify-end">
          <select
            onChange={e => {
              if (e.target.value) {
                const cotId  = e.target.value
                const cotNum = activas.find(p => p.cotizacion_id === cotId)?.cotizacion?.numero_cotizacion
                  ?? activas.find(p => p.cotizacion_id === cotId)?.cotizacion_numero ?? cotId
                setConfirmCot(cotId)
                setConfirmCotNum(cotNum)
                e.target.value = ''
              }
            }}
            defaultValue=""
            className="bg-zinc-900 border border-zinc-700 text-zinc-400 text-xs rounded-lg px-3 py-1.5 hover:border-red-500/40 transition-colors">
            <option value="" disabled>Liberar toda una cotización…</option>
            {[...new Set(activas.map(p => p.cotizacion_id))].map(cotId => {
              const p = activas.find(x => x.cotizacion_id === cotId)!
              const num = p.cotizacion?.numero_cotizacion ?? p.cotizacion_numero ?? cotId
              return <option key={cotId} value={cotId}>{num}</option>
            })}
          </select>
        </div>
      )}

      {/* Modal: confirmar Aprobar */}
      {confirmAprobar && createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="bg-zinc-900 border border-zinc-700 rounded-2xl p-6 w-full max-w-sm text-center space-y-4">
            <div className="text-3xl">✅</div>
            <h4 className="text-white font-bold">¿Aprobar esta p-reserva?</h4>
            <p className="text-zinc-400 text-sm">
              La referencia <span className="font-mono text-violet-400 font-semibold">{modalRef}</span> quedará en estado{' '}
              <span className="text-green-400 font-semibold">CONFIRMADA</span> y seguirá bloqueando inventario.
            </p>
            <div className="flex gap-3">
              <button onClick={() => doAprobar(confirmAprobar)} disabled={pending}
                className="flex-1 py-2 rounded-xl bg-green-600 hover:bg-green-500 text-white font-semibold text-sm disabled:opacity-50 transition-colors">
                {pending ? 'Aprobando…' : 'Sí, aprobar'}
              </button>
              <button onClick={() => setConfirmAprobar(null)}
                className="flex-1 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-sm transition-colors">
                Cancelar
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Modal: confirmar Rechazar */}
      {confirmRechazar && createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="bg-zinc-900 border border-zinc-700 rounded-2xl p-6 w-full max-w-sm text-center space-y-4">
            <div className="text-3xl">🔓</div>
            <h4 className="text-white font-bold">¿Rechazar esta p-reserva?</h4>
            <p className="text-zinc-400 text-sm">
              La referencia <span className="font-mono text-violet-400 font-semibold">{modalRef}</span> será liberada y el stock volverá al disponible.
            </p>
            <div className="flex gap-3">
              <button onClick={() => doRechazar(confirmRechazar)} disabled={pending}
                className="flex-1 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white font-semibold text-sm disabled:opacity-50 transition-colors">
                {pending ? 'Rechazando…' : 'Sí, rechazar'}
              </button>
              <button onClick={() => setConfirmRechazar(null)}
                className="flex-1 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-sm transition-colors">
                Cancelar
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Modal: liberar toda la cotización */}
      {confirmCot && createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="bg-zinc-900 border border-zinc-700 rounded-2xl p-6 w-full max-w-sm text-center space-y-4">
            <div className="text-3xl">🔓</div>
            <h4 className="text-white font-bold">¿Liberar todas las p-reservas?</h4>
            <p className="text-zinc-400 text-sm">Se liberarán <span className="text-white font-semibold">todas</span> las referencias de la cotización</p>
            <p className="text-amber-400 font-mono text-sm font-bold">{confirmCotNum}</p>
            <div className="flex gap-3">
              <button onClick={() => doLiberarTodas(confirmCot)} disabled={pending}
                className="flex-1 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white font-semibold text-sm disabled:opacity-50 transition-colors">
                {pending ? 'Liberando…' : 'Sí, liberar todo'}
              </button>
              <button onClick={() => setConfirmCot(null)}
                className="flex-1 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-sm transition-colors">
                Cancelar
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  )
}
