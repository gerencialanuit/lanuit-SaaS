'use client'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { reversarCierreMes } from '@/app/actions'

const fmtCOP = (v: number) =>
  new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(v)
const fmtNum = (v: number) => v.toLocaleString('es-CO', { maximumFractionDigits: 2 })
const fmtFecha = (iso: string) =>
  new Date(iso).toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })

type Cierre = {
  id:               string
  periodo:          string
  total_referencias: number
  total_unidades:   number
  valor_total:      number
  creado_por:       string | null
  created_at:       string
}

export default function CierresMesTabla({ cierres }: { cierres: Cierre[] }) {
  const [isPending, startTransition] = useTransition()
  const [confirmar, setConfirmar]    = useState<Cierre | null>(null)
  const [error,     setError]        = useState<string | null>(null)
  const router = useRouter()

  function ejecutarReverso() {
    if (!confirmar) return
    setError(null)
    startTransition(async () => {
      try {
        await reversarCierreMes(confirmar.id)
        setConfirmar(null)
        router.refresh()
      } catch (e: any) {
        setError(e.message)
      }
    })
  }

  return (
    <>
      <div className="bg-zinc-950 border border-zinc-800 rounded-2xl overflow-hidden">
        <div className="px-5 py-3 border-b border-zinc-800">
          <h2 className="text-sm font-semibold text-white">
            Historial de cierres
            <span className="ml-2 text-xs text-zinc-400 font-normal">{cierres.length} períodos</span>
          </h2>
        </div>
        <table className="w-full text-xs">
          <thead>
            <tr className="text-zinc-500 uppercase tracking-wider border-b border-zinc-800 bg-zinc-900/40">
              <th className="text-left px-4 py-3">Período</th>
              <th className="text-right px-4 py-3">Referencias</th>
              <th className="text-right px-4 py-3">Unidades</th>
              <th className="text-right px-4 py-3">Valor total</th>
              <th className="text-left px-4 py-3">Generado</th>
              <th className="text-right px-4 py-3">Var.</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800/50">
            {cierres.map((c, idx) => {
              const prev   = cierres[idx + 1]
              const varPct = prev
                ? ((Number(c.valor_total) - Number(prev.valor_total)) / Math.max(1, Number(prev.valor_total))) * 100
                : null
              return (
                <tr key={c.id} className="hover:bg-zinc-900/40 transition-colors group">
                  <td className="px-4 py-3">
                    <p className="font-mono font-bold text-white">{c.periodo}</p>
                    {idx === 0 && (
                      <span className="text-[9px] font-bold text-green-400">ÚLTIMO</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-zinc-300 tabular-nums">
                    {Number(c.total_referencias).toLocaleString('es-CO')}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-zinc-300 tabular-nums">
                    {fmtNum(Number(c.total_unidades))}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-amber-400 font-bold tabular-nums">
                    {fmtCOP(Number(c.valor_total))}
                  </td>
                  <td className="px-4 py-3 text-zinc-500">{fmtFecha(c.created_at)}</td>
                  <td className="px-4 py-3 text-right">
                    {varPct !== null && (
                      <span className={`text-[10px] font-mono font-bold ${varPct >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                        {varPct >= 0 ? '▲' : '▼'} {Math.abs(varPct).toFixed(1)}%
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      onClick={() => { setError(null); setConfirmar(c) }}
                      disabled={isPending}
                      className="opacity-0 group-hover:opacity-100 transition-opacity px-2 py-1 text-[10px] text-red-400 hover:text-red-300 border border-red-500/30 hover:border-red-500/60 rounded-lg disabled:opacity-30"
                      title="Reversar cierre"
                    >
                      ↩ Reversar
                    </button>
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

            <div>
              <h2 className="text-lg font-bold text-red-400">↩ Reversar cierre</h2>
              <p className="text-zinc-400 text-sm mt-1">
                Período <span className="font-mono text-white font-bold">{confirmar.periodo}</span>
              </p>
            </div>

            <div className="bg-zinc-800 rounded-xl p-4 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-zinc-400">Referencias</span>
                <span className="font-mono text-zinc-200">{Number(confirmar.total_referencias).toLocaleString('es-CO')}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Unidades</span>
                <span className="font-mono text-zinc-200">{fmtNum(Number(confirmar.total_unidades))}</span>
              </div>
              <div className="flex justify-between pt-1 border-t border-zinc-700">
                <span className="text-zinc-300 font-medium">Valor total</span>
                <span className="font-mono text-amber-400 font-bold">{fmtCOP(Number(confirmar.valor_total))}</span>
              </div>
            </div>

            <div className="bg-amber-500/10 border border-amber-500/20 rounded-xl p-3 text-xs text-amber-300 space-y-1">
              <p className="font-semibold">⚠ Este cierre será eliminado permanentemente.</p>
              <p>Podrás volver a generarlo con los valores actuales del inventario una vez realizadas las correcciones necesarias.</p>
            </div>

            {error && (
              <p className="text-red-400 text-xs bg-red-500/10 border border-red-500/20 px-3 py-2 rounded-lg">{error}</p>
            )}

            <div className="flex gap-2 justify-end">
              <button
                onClick={() => setConfirmar(null)}
                disabled={isPending}
                className="px-4 py-2 text-sm text-zinc-400 hover:text-zinc-200 border border-zinc-700 rounded-lg transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={ejecutarReverso}
                disabled={isPending}
                className="px-5 py-2 text-sm font-bold bg-red-500 hover:bg-red-400 disabled:opacity-50 text-white rounded-lg transition-colors"
              >
                {isPending ? 'Reversando…' : 'Confirmar reverso'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
