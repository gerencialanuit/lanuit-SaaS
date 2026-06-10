'use client'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { LoteCuarentena } from '@/app/inventario/cuarentena/page'
import { liberarCuarentena } from '@/app/actions'

const fmtCOP = (v: number) =>
  new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(v)
const fmtFecha = (iso: string) =>
  new Date(iso).toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' })

type Confirmar = { lote: LoteCuarentena; accion: 'liberar' | 'destruir' }

export default function CuarentenaTabla({ lotes }: { lotes: LoteCuarentena[] }) {
  const [isPending, startTransition] = useTransition()
  const [error,       setError]       = useState<string | null>(null)
  const [confirmar,   setConfirmar]   = useState<Confirmar | null>(null)
  const [motivo,      setMotivo]      = useState('')
  const router = useRouter()

  function abrir(lote: LoteCuarentena, accion: 'liberar' | 'destruir') {
    setError(null)
    setMotivo('')
    setConfirmar({ lote, accion })
  }

  function ejecutar() {
    if (!confirmar) return
    startTransition(async () => {
      try {
        await liberarCuarentena({
          lote_id: confirmar.lote.id,
          accion:  confirmar.accion,
          motivo:  motivo || undefined,
        })
        setConfirmar(null)
        router.refresh()
      } catch (e: any) {
        setError(e.message)
      }
    })
  }

  return (
    <>
      {/* ── Tabla ── */}
      <div className="bg-zinc-950 border border-zinc-800 rounded-2xl overflow-hidden">
        <table className="w-full text-xs">
          <thead>
            <tr className="text-zinc-500 uppercase tracking-wider border-b border-zinc-800 bg-zinc-900/40">
              <th className="text-left px-4 py-3">Lote</th>
              <th className="text-left px-4 py-3">Referencia</th>
              <th className="text-left px-4 py-3">Descripción</th>
              <th className="text-right px-4 py-3">Cant.</th>
              <th className="text-right px-4 py-3">Valor est.</th>
              <th className="text-left px-4 py-3">Ingreso</th>
              <th className="text-left px-4 py-3">Vencimiento</th>
              <th className="text-left px-4 py-3">Notas</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800/50">
            {lotes.map(l => {
              const vencido = l.fecha_vencimiento && new Date(l.fecha_vencimiento) < new Date()
              return (
                <tr key={l.id} className="hover:bg-zinc-900/40 transition-colors">
                  <td className="px-4 py-3">
                    <p className="font-mono text-amber-400 font-bold text-[11px]">{l.numero_lote}</p>
                    {l.ubicacion && <p className="text-[10px] text-zinc-600">{l.ubicacion}</p>}
                  </td>
                  <td className="px-4 py-3 font-mono text-white font-semibold">{l.referencia}</td>
                  <td className="px-4 py-3 text-zinc-400 max-w-[200px] truncate" title={l.descripcion ?? ''}>
                    <p>{l.descripcion ?? '—'}</p>
                    {l.marca && <p className="text-[10px] text-zinc-600">{l.marca}</p>}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-white tabular-nums">
                    {l.cantidad_actual.toLocaleString('es-CO')}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-zinc-300 tabular-nums">
                    {l.valor_estimado > 0 ? fmtCOP(l.valor_estimado) : '—'}
                  </td>
                  <td className="px-4 py-3 text-zinc-400">{fmtFecha(l.fecha_ingreso)}</td>
                  <td className="px-4 py-3">
                    {l.fecha_vencimiento ? (
                      <span className={`text-[11px] font-mono ${vencido ? 'text-red-400 font-bold' : 'text-zinc-400'}`}>
                        {vencido ? '⚠ ' : ''}{fmtFecha(l.fecha_vencimiento)}
                      </span>
                    ) : (
                      <span className="text-zinc-600">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-zinc-500 text-[11px] max-w-[140px] truncate" title={l.notas ?? ''}>
                    {l.notas ?? '—'}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1.5 justify-end">
                      <button
                        onClick={() => abrir(l, 'liberar')}
                        disabled={isPending}
                        className="px-2.5 py-1 text-[10px] font-bold bg-green-500/15 hover:bg-green-500/25 text-green-400 border border-green-500/30 rounded-lg transition-colors disabled:opacity-50"
                      >
                        ✓ Liberar
                      </button>
                      <button
                        onClick={() => abrir(l, 'destruir')}
                        disabled={isPending}
                        className="px-2.5 py-1 text-[10px] font-bold bg-red-500/15 hover:bg-red-500/25 text-red-400 border border-red-500/30 rounded-lg transition-colors disabled:opacity-50"
                      >
                        🗑 Destruir
                      </button>
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {/* ── Modal de confirmación ── */}
      {confirmar && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="bg-zinc-900 border border-zinc-700 rounded-2xl w-full max-w-md p-6 space-y-5">

            {/* Header */}
            <div>
              <h2 className={`text-lg font-bold ${confirmar.accion === 'liberar' ? 'text-green-400' : 'text-red-400'}`}>
                {confirmar.accion === 'liberar' ? '✓ Liberar lote' : '🗑 Destruir lote'}
              </h2>
              <p className="text-zinc-400 text-sm mt-1">
                Lote <span className="font-mono text-amber-400">{confirmar.lote.numero_lote}</span> —{' '}
                {confirmar.lote.referencia}
              </p>
            </div>

            {/* Detalle */}
            <div className={`rounded-xl p-4 text-sm space-y-1 ${
              confirmar.accion === 'liberar'
                ? 'bg-green-500/10 border border-green-500/20 text-green-300'
                : 'bg-red-500/10 border border-red-500/20 text-red-300'
            }`}>
              {confirmar.accion === 'liberar' ? (
                <p>El lote pasará al estado <strong>Activo</strong> y estará disponible nuevamente.</p>
              ) : (
                <>
                  <p>El lote se marcará como <strong>Agotado</strong> y se generará un <strong>ajuste negativo</strong> por {confirmar.lote.cantidad_actual.toLocaleString('es-CO')} unidades.</p>
                  {confirmar.lote.valor_estimado > 0 && (
                    <p className="text-[11px] opacity-80">Impacto estimado: {fmtCOP(confirmar.lote.valor_estimado)}</p>
                  )}
                </>
              )}
            </div>

            {/* Motivo */}
            <div>
              <label className="text-[10px] text-zinc-400 uppercase tracking-widest block mb-1">
                {confirmar.accion === 'liberar' ? 'Motivo / observación (opcional)' : 'Motivo de destrucción (opcional)'}
              </label>
              <input
                type="text"
                value={motivo}
                onChange={e => setMotivo(e.target.value)}
                placeholder={confirmar.accion === 'liberar' ? 'ej. Inspección aprobada' : 'ej. Producto vencido, contaminado'}
                className="w-full px-3 py-2 bg-zinc-800 border border-zinc-700 rounded-lg text-sm text-white focus:outline-none focus:border-amber-500"
              />
            </div>

            {error && (
              <p className="text-red-400 text-xs bg-red-500/10 border border-red-500/20 px-3 py-2 rounded-lg">{error}</p>
            )}

            {/* Acciones */}
            <div className="flex gap-2 justify-end">
              <button
                onClick={() => setConfirmar(null)}
                disabled={isPending}
                className="px-4 py-2 text-sm text-zinc-400 hover:text-zinc-200 border border-zinc-700 rounded-lg transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={ejecutar}
                disabled={isPending}
                className={`px-5 py-2 text-sm font-bold rounded-lg transition-colors disabled:opacity-50 ${
                  confirmar.accion === 'liberar'
                    ? 'bg-green-500 hover:bg-green-400 text-black'
                    : 'bg-red-500 hover:bg-red-400 text-white'
                }`}
              >
                {isPending ? 'Procesando…' : confirmar.accion === 'liberar' ? 'Confirmar liberación' : 'Confirmar destrucción'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
