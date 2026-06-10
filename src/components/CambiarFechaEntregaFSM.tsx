'use client'
import { useState, useTransition } from 'react'
import { actualizarFechaEntregaPedido } from '@/app/actions'

// ─── Tipos ────────────────────────────────────────────────────────────────────
type CambioFecha = {
  id: string
  fecha_anterior: string | null
  fecha_nueva: string
  motivo: string | null
  usuario: string | null
  created_at: string
}

type Props = {
  pedidoId: string
  fechaActual: string | null
  historial: CambioFecha[]
}

// ─── Helpers ─────────────────────────────────────────────────────────────────
const fmtFecha = (iso: string | null | undefined) => {
  if (!iso) return '—'
  // Manejar tanto DATE (YYYY-MM-DD) como TIMESTAMPTZ
  const dt = new Date(iso.includes('T') ? iso : iso + 'T12:00:00')
  return dt.toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' })
}

const fmtHora = (iso: string | null | undefined) => {
  if (!iso) return ''
  const dt = new Date(iso)
  return dt.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit', hour12: false })
}

// Días desde hoy hasta una fecha
const diasRestantes = (iso: string | null | undefined) => {
  if (!iso) return null
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0)
  const fecha = new Date(iso + 'T12:00:00')
  return Math.floor((fecha.getTime() - hoy.getTime()) / 86400000)
}

// ─── Componente ───────────────────────────────────────────────────────────────
export default function CambiarFechaEntregaFSM({ pedidoId, fechaActual, historial }: Props) {
  const [editando,    setEditando]    = useState(false)
  const [fechaNueva,  setFechaNueva]  = useState(fechaActual ?? '')
  const [motivo,      setMotivo]      = useState('')
  const [error,       setError]       = useState<string | null>(null)
  const [isPending,   startTransition] = useTransition()

  const dias = diasRestantes(fechaActual)
  const urgenciaColor =
    dias === null         ? 'text-zinc-500'  :
    dias < 0              ? 'text-red-400'   :
    dias < 7              ? 'text-red-400'   :
    dias < 14             ? 'text-amber-400' :
                            'text-green-400'

  const urgenciaLabel =
    dias === null ? '' :
    dias < 0      ? `Vencida hace ${Math.abs(dias)} día(s)` :
    dias === 0    ? 'Hoy' :
    dias === 1    ? 'Mañana' :
                    `En ${dias} día(s)`

  const handleGuardar = () => {
    setError(null)
    if (!fechaNueva) { setError('Selecciona una fecha'); return }
    if (!motivo.trim()) { setError('Ingresa un motivo para el cambio'); return }

    startTransition(async () => {
      try {
        await actualizarFechaEntregaPedido({
          pedido_id:  pedidoId,
          fecha_nueva: fechaNueva,
          motivo:     motivo.trim(),
          usuario:    'comercial',
        })
        setEditando(false)
        setMotivo('')
      } catch (err: any) {
        setError(err.message ?? 'Error al guardar')
      }
    })
  }

  const handleCancelar = () => {
    setEditando(false)
    setFechaNueva(fechaActual ?? '')
    setMotivo('')
    setError(null)
  }

  return (
    <div className="space-y-4">

      {/* ── Fecha actual ── */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs text-zinc-500 mb-0.5">Fecha Planeada de Entrega</p>
          <p className="text-white font-semibold text-sm">{fmtFecha(fechaActual)}</p>
          {urgenciaLabel && (
            <p className={`text-xs mt-0.5 font-medium ${urgenciaColor}`}>{urgenciaLabel}</p>
          )}
        </div>
        {!editando && (
          <button
            type="button"
            onClick={() => setEditando(true)}
            className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-400 hover:text-white text-xs font-medium transition-colors"
          >
            ✏️ Cambiar fecha
          </button>
        )}
      </div>

      {/* ── Formulario de cambio ── */}
      {editando && (
        <div className="bg-zinc-900 border border-zinc-700 rounded-xl p-4 space-y-3">
          <p className="text-xs font-semibold text-white">Cambiar fecha de entrega</p>

          <div>
            <label className="text-xs text-zinc-400 mb-1 block">Nueva fecha *</label>
            <input
              type="date"
              value={fechaNueva}
              onChange={e => setFechaNueva(e.target.value)}
              className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
            />
          </div>

          <div>
            <label className="text-xs text-zinc-400 mb-1 block">Motivo del cambio *</label>
            <textarea
              value={motivo}
              onChange={e => setMotivo(e.target.value)}
              rows={2}
              placeholder="Ej: El cliente solicitó posponer la entrega al proyecto X..."
              className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-600 resize-none focus:outline-none focus:border-amber-500"
            />
          </div>

          {error && (
            <p className="text-xs text-red-400">⚠️ {error}</p>
          )}

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={handleGuardar}
              disabled={isPending}
              className="flex-1 px-3 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-gray-900 text-xs font-semibold transition-colors"
            >
              {isPending ? 'Guardando…' : '✓ Guardar cambio'}
            </button>
            <button
              type="button"
              onClick={handleCancelar}
              disabled={isPending}
              className="px-3 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs font-medium transition-colors"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      {/* ── Historial de cambios ── */}
      {historial.length > 0 && (
        <div className="mt-2">
          <p className="text-xs text-zinc-500 font-semibold uppercase tracking-wide mb-3 flex items-center gap-2">
            Historial de cambios de fecha
            <span className="px-1.5 py-0.5 rounded-full bg-zinc-800 text-zinc-400 font-semibold">{historial.length}</span>
          </p>

          {/* Timeline */}
          <div className="relative pl-5">
            <div className="absolute left-[7px] top-2 bottom-2 w-px bg-zinc-800" />
            <div className="space-y-4">
              {historial.map((h) => (
                <div key={h.id} className="relative flex gap-3">
                  {/* Dot */}
                  <div className="absolute -left-5 top-1 w-3 h-3 rounded-full border-2 border-zinc-950 bg-amber-500 shrink-0" />

                  {/* Contenido */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-baseline gap-2 flex-wrap">
                      <div className="flex items-center gap-1.5 text-xs">
                        {h.fecha_anterior && (
                          <>
                            <span className="text-zinc-500 line-through">{fmtFecha(h.fecha_anterior)}</span>
                            <span className="text-zinc-600">→</span>
                          </>
                        )}
                        <span className="text-white font-semibold">{fmtFecha(h.fecha_nueva)}</span>
                      </div>
                      <div className="ml-auto flex items-center gap-2 shrink-0">
                        <span className="text-[10px] text-zinc-500 tabular-nums">{fmtFecha(h.created_at)}</span>
                        <span className="text-[10px] text-zinc-700 tabular-nums">{fmtHora(h.created_at)}</span>
                      </div>
                    </div>
                    {(h.motivo || h.usuario) && (
                      <div className="mt-1 flex flex-wrap gap-2">
                        {h.motivo && (
                          <p className="text-xs text-zinc-300 bg-zinc-900 border border-zinc-800 rounded-lg px-2.5 py-1">
                            {h.motivo}
                          </p>
                        )}
                        {h.usuario && h.usuario !== 'sistema' && (
                          <p className="text-xs text-zinc-600">por {h.usuario}</p>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
