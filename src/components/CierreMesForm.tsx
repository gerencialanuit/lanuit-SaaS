'use client'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { guardarCierreMes } from '@/app/actions'

const fmtCOP = (v: number) =>
  new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(v)
const fmtNum = (v: number) => v.toLocaleString('es-CO', { maximumFractionDigits: 2 })

type Props = {
  periodoActual: string   // 'YYYY-MM'
  tieneActual:   boolean
  valorActual:   number
  refs:          number
  unidades:      number
}

export default function CierreMesForm({ periodoActual, tieneActual, valorActual, refs, unidades }: Props) {
  const [isPending, startTransition] = useTransition()
  const [error,    setError]   = useState<string | null>(null)
  const [exito,    setExito]   = useState(false)
  const [periodo,  setPeriodo] = useState(periodoActual)
  const router = useRouter()

  function generar() {
    setError(null)
    setExito(false)
    startTransition(async () => {
      try {
        await guardarCierreMes(periodo)
        setExito(true)
        router.refresh()
      } catch (e: any) {
        setError(e.message)
      }
    })
  }

  return (
    <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-5 space-y-4">
      <h3 className="text-sm font-semibold text-white">Generar cierre de período</h3>

      {/* Preview */}
      <div className="bg-zinc-900 rounded-xl p-4 space-y-2">
        <div className="flex justify-between text-xs">
          <span className="text-zinc-400">Período</span>
          <span className="font-mono text-white font-bold">{periodo}</span>
        </div>
        <div className="flex justify-between text-xs">
          <span className="text-zinc-400">Referencias</span>
          <span className="font-mono text-zinc-200">{refs.toLocaleString('es-CO')}</span>
        </div>
        <div className="flex justify-between text-xs">
          <span className="text-zinc-400">Unidades</span>
          <span className="font-mono text-zinc-200">{fmtNum(unidades)}</span>
        </div>
        <div className="flex justify-between text-xs pt-1 border-t border-zinc-800">
          <span className="text-zinc-300 font-medium">Valor total</span>
          <span className="font-mono text-amber-400 font-bold">{fmtCOP(valorActual)}</span>
        </div>
      </div>

      {/* Selector de período */}
      <div>
        <label className="text-[10px] text-zinc-400 uppercase tracking-widest block mb-1">Período</label>
        <input
          type="month"
          value={periodo}
          onChange={e => { setPeriodo(e.target.value); setExito(false); setError(null) }}
          className="w-full px-3 py-2 bg-zinc-900 border border-zinc-700 rounded-lg text-sm text-white focus:outline-none focus:border-amber-500"
        />
      </div>

      {periodo === periodoActual && tieneActual && (
        <div className="text-xs text-amber-400 bg-amber-500/10 border border-amber-500/20 px-3 py-2 rounded-lg">
          ⚠ Ya existe un cierre para {periodoActual}. Selecciona otro período.
        </div>
      )}

      {error && (
        <p className="text-red-400 text-xs bg-red-500/10 border border-red-500/20 px-3 py-2 rounded-lg">{error}</p>
      )}

      {exito && (
        <p className="text-green-400 text-xs bg-green-500/10 border border-green-500/20 px-3 py-2 rounded-lg">
          ✅ Cierre generado correctamente para {periodo}
        </p>
      )}

      <button
        onClick={generar}
        disabled={isPending || (periodo === periodoActual && tieneActual)}
        className="w-full py-2.5 bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-black font-bold text-sm rounded-xl transition-colors"
      >
        {isPending ? 'Generando…' : '📸 Generar cierre'}
      </button>
    </div>
  )
}
