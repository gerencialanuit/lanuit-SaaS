'use client'
import { useState, useTransition } from 'react'
import {
  confirmarDespacho,
  registrarEntregaObra,
  actualizarTransporteDespacho,
} from '@/app/actions'

type Props = {
  despachoId:     string
  estado:         string
  tipoDespacho:   'Interno' | 'Externo'
  transportador?: string | null
  vehiculo?:      string | null
  numeroGuia?:    string | null
}

// Etiquetas dinámicas según tipo
const LABELS = {
  Interno: {
    responsable: 'Conductor',
    responsablePH: 'Nombre del conductor',
    vehiculo:    'Vehículo / Placa',
    guia:        null,  // no aplica
    tipoBadge:   '🚛 Transporte propio',
  },
  Externo: {
    responsable: 'Operador Logístico',
    responsablePH: 'Nombre de la empresa',
    vehiculo:    'Vehículo / Placa',
    guia:        'Nº Guía / Tracking',
    tipoBadge:   '📦 Operador logístico',
  },
} as const

export default function AccionesDespacho({
  despachoId, estado, tipoDespacho,
  transportador: initTransp = '',
  vehiculo:      initVehic  = '',
  numeroGuia:    initGuia   = '',
}: Props) {
  const [isPending, startTransition] = useTransition()
  const [error, setError]   = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  // Transporte
  const [transp, setTransp] = useState(initTransp ?? '')
  const [vehic,  setVehic]  = useState(initVehic  ?? '')
  const [guia,   setGuia]   = useState(initGuia   ?? '')
  const [editTransp, setEditTransp] = useState(false)

  // Entrega en obra
  const [showEntrega, setShowEntrega]   = useState(false)
  const [fechaEntrega, setFechaEntrega] = useState('')
  const [recibidoPor,  setRecibidoPor]  = useState('')
  const [obsEntrega,   setObsEntrega]   = useState('')

  const lbl = LABELS[tipoDespacho] ?? LABELS.Externo

  function run(fn: () => Promise<void>, msg: string) {
    setError(null)
    setSuccess(null)
    startTransition(async () => {
      try {
        await fn()
        setSuccess(msg)
      } catch (e: any) {
        setError(e.message ?? 'Error inesperado')
      }
    })
  }

  return (
    <div className="space-y-4">

      {/* Mensajes */}
      {error   && <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">{error}</p>}
      {success && <p className="text-xs text-green-400 bg-green-500/10 border border-green-500/20 rounded-lg px-3 py-2">✓ {success}</p>}

      {/* ── TIPO BADGE ─────────────────────────────────────────────── */}
      <div className="bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 flex items-center justify-between">
        <span className="text-xs text-zinc-500">Tipo de despacho</span>
        <span className="text-xs font-semibold text-white">{lbl.tipoBadge}</span>
      </div>

      {/* ── CONFIRMAR ALISTAMIENTO ─────────────────────────────── */}
      {estado === 'Preparando' && (
        <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-4 space-y-3">
          <h3 className="text-sm font-semibold text-white">Confirmar Alistamiento</h3>
          <p className="text-xs text-zinc-500">
            Al confirmar, se registra la salida de bodega, se descuenta el inventario y se liberan las reservas.
          </p>
          <button
            onClick={() => run(
              () => confirmarDespacho(despachoId),
              'Despacho confirmado. Inventario actualizado.'
            )}
            disabled={isPending}
            className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-black text-sm font-bold transition-colors"
          >
            {isPending ? 'Procesando…' : '📦 Confirmar Salida de Bodega'}
          </button>
        </div>
      )}

      {/* ── TRANSPORTE ────────────────────────────────────────────── */}
      {(estado === 'Despachado' || estado === 'Preparando') && (
        <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white">
              {tipoDespacho === 'Interno' ? 'Datos del Conductor' : 'Datos del Operador'}
            </h3>
            {!editTransp && (
              <button onClick={() => setEditTransp(true)}
                className="text-xs text-zinc-500 hover:text-zinc-300 transition-colors">
                ✏️ Editar
              </button>
            )}
          </div>

          {!editTransp ? (
            <div className={`grid gap-3 text-xs ${lbl.guia ? 'grid-cols-3' : 'grid-cols-2'}`}>
              <div>
                <p className="text-zinc-500">{lbl.responsable}</p>
                <p className="text-white mt-0.5">{transp || '—'}</p>
              </div>
              <div>
                <p className="text-zinc-500">{lbl.vehiculo}</p>
                <p className="text-white mt-0.5">{vehic || '—'}</p>
              </div>
              {lbl.guia && (
                <div>
                  <p className="text-zinc-500">{lbl.guia}</p>
                  <p className="text-white mt-0.5">{guia || '—'}</p>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              {/* Conductor / Operador */}
              <div>
                <label className="text-[10px] text-zinc-500 uppercase tracking-widest">{lbl.responsable}</label>
                <input
                  value={transp}
                  onChange={e => setTransp(e.target.value)}
                  placeholder={lbl.responsablePH}
                  className="w-full mt-1 px-3 py-1.5 bg-zinc-900 border border-zinc-700 rounded-lg text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-zinc-500"
                />
              </div>
              {/* Vehículo */}
              <div>
                <label className="text-[10px] text-zinc-500 uppercase tracking-widest">{lbl.vehiculo}</label>
                <input
                  value={vehic}
                  onChange={e => setVehic(e.target.value)}
                  placeholder={tipoDespacho === 'Interno' ? 'EJ: ABC-123' : 'Opcional'}
                  className="w-full mt-1 px-3 py-1.5 bg-zinc-900 border border-zinc-700 rounded-lg text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-zinc-500"
                />
              </div>
              {/* Guía — solo Externo */}
              {lbl.guia && (
                <div>
                  <label className="text-[10px] text-zinc-500 uppercase tracking-widest">{lbl.guia}</label>
                  <input
                    value={guia}
                    onChange={e => setGuia(e.target.value)}
                    placeholder="Ej: 1234567890"
                    className="w-full mt-1 px-3 py-1.5 bg-zinc-900 border border-zinc-700 rounded-lg text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-zinc-500"
                  />
                </div>
              )}
              <div className="flex gap-2 pt-1">
                <button
                  onClick={() => run(
                    () => actualizarTransporteDespacho({
                      despacho_id:  despachoId,
                      transportador: transp,
                      vehiculo:      vehic,
                      numero_guia:   lbl.guia ? guia : undefined,
                    }),
                    'Datos guardados.'
                  )}
                  disabled={isPending}
                  className="flex-1 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 disabled:opacity-50 text-white text-xs font-semibold transition-colors"
                >
                  {isPending ? '…' : 'Guardar'}
                </button>
                <button onClick={() => setEditTransp(false)}
                  className="px-4 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-400 text-xs transition-colors">
                  Cancelar
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── REGISTRAR ENTREGA EN OBRA ─────────────────────────────── */}
      {estado === 'Despachado' && (
        <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white">Entrega en Obra</h3>
            {!showEntrega && (
              <button onClick={() => setShowEntrega(true)}
                className="text-xs text-amber-400 hover:text-amber-300 font-semibold transition-colors">
                + Registrar
              </button>
            )}
          </div>

          {showEntrega && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] text-zinc-500 uppercase tracking-widest">Fecha de entrega *</label>
                  <input type="date" value={fechaEntrega} onChange={e => setFechaEntrega(e.target.value)}
                    className="w-full mt-1 px-3 py-1.5 bg-zinc-900 border border-zinc-700 rounded-lg text-sm text-white focus:outline-none focus:border-zinc-500" />
                </div>
                <div>
                  <label className="text-[10px] text-zinc-500 uppercase tracking-widest">Recibido por *</label>
                  <input value={recibidoPor} onChange={e => setRecibidoPor(e.target.value)}
                    placeholder="Nombre y cargo"
                    className="w-full mt-1 px-3 py-1.5 bg-zinc-900 border border-zinc-700 rounded-lg text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-zinc-500" />
                </div>
              </div>
              <div>
                <label className="text-[10px] text-zinc-500 uppercase tracking-widest">Observaciones</label>
                <textarea value={obsEntrega} onChange={e => setObsEntrega(e.target.value)} rows={2}
                  className="w-full mt-1 px-3 py-1.5 bg-zinc-900 border border-zinc-700 rounded-lg text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-zinc-500 resize-none" />
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => {
                    if (!fechaEntrega || !recibidoPor.trim()) { setError('Fecha y persona son requeridos'); return }
                    run(
                      () => registrarEntregaObra({ despacho_id: despachoId, fecha_entrega_real: fechaEntrega, recibido_por: recibidoPor, observaciones_entrega: obsEntrega }),
                      'Entrega registrada correctamente.'
                    )
                    setShowEntrega(false)
                  }}
                  disabled={isPending}
                  className="flex-1 py-2.5 rounded-xl bg-green-600 hover:bg-green-500 disabled:opacity-50 text-white text-xs font-bold transition-colors"
                >
                  {isPending ? '…' : '✓ Confirmar Entrega en Obra'}
                </button>
                <button onClick={() => setShowEntrega(false)}
                  className="px-4 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-400 text-xs transition-colors">
                  Cancelar
                </button>
              </div>
            </div>
          )}

          {!showEntrega && estado === 'Despachado' && (
            <p className="text-xs text-zinc-600">Pendiente de confirmación en obra</p>
          )}
        </div>
      )}

      {/* ── ENTREGADO ─────────────────────────────────────────────── */}
      {estado === 'Entregado' && (
        <div className="bg-green-500/10 border border-green-500/30 rounded-xl p-4">
          <p className="text-sm font-semibold text-green-400">✓ Entregado en obra</p>
          <p className="text-xs text-green-400/70 mt-0.5">La entrega fue confirmada exitosamente.</p>
        </div>
      )}
    </div>
  )
}
