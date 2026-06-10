'use client'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { crearConteo } from '@/app/actions'

type Props = {
  totalProductosConStock: number
}

export default function ConteoForm({ totalProductosConStock }: Props) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [open, setOpen] = useState(false)

  const hoy = new Date().toISOString().split('T')[0]

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError(null)
    const fd = new FormData(e.currentTarget)

    startTransition(async () => {
      try {
        const id = await crearConteo({
          nombre:            (fd.get('nombre') as string).trim() || null,
          ciclo:             fd.get('ciclo') as string,
          clasificacion_abc: fd.get('clasificacion_abc') as 'A' | 'B' | 'C' | 'Todos',
          fecha_programada:  fd.get('fecha_programada') as string,
          observaciones:     (fd.get('observaciones') as string).trim() || null,
        })
        setOpen(false)
        router.push(`/inventario/conteos/${id}`)
      } catch (err: any) {
        setError(err.message)
      }
    })
  }

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="w-full py-3 bg-amber-500 hover:bg-amber-400 text-black font-bold rounded-xl transition-colors text-sm">
        + Programar nuevo conteo
      </button>
    )
  }

  return (
    <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-5 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-white">Nuevo conteo</h3>
        <button onClick={() => { setOpen(false); setError(null) }}
          className="text-zinc-500 hover:text-zinc-300 text-sm transition-colors">✕</button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3">

        <div>
          <label className="text-[10px] text-zinc-400 uppercase tracking-widest block mb-1">
            Nombre <span className="text-zinc-600 normal-case">(opcional)</span>
          </label>
          <input name="nombre" placeholder="ej. Conteo mensual Clase A — Abril"
            className="w-full px-3 py-2 bg-zinc-900 border border-zinc-700 rounded-lg text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-amber-500" />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-[10px] text-zinc-400 uppercase tracking-widest block mb-1">Ciclo</label>
            <select name="ciclo" required
              className="w-full px-3 py-2 bg-zinc-900 border border-zinc-700 rounded-lg text-sm text-white focus:outline-none focus:border-amber-500">
              <option value="Mensual">Mensual</option>
              <option value="Trimestral">Trimestral</option>
              <option value="Semestral">Semestral</option>
              <option value="Anual">Anual</option>
              <option value="Spot">Spot (único)</option>
            </select>
          </div>
          <div>
            <label className="text-[10px] text-zinc-400 uppercase tracking-widest block mb-1">Clase ABC</label>
            <select name="clasificacion_abc" required
              className="w-full px-3 py-2 bg-zinc-900 border border-zinc-700 rounded-lg text-sm text-white focus:outline-none focus:border-amber-500">
              <option value="A">A — Alto valor (≤80%)</option>
              <option value="B">B — Medio (80–95%)</option>
              <option value="C">C — Bajo (95–100%)</option>
              <option value="Todos">Todos los productos</option>
            </select>
          </div>
        </div>

        <div>
          <label className="text-[10px] text-zinc-400 uppercase tracking-widest block mb-1">Fecha programada</label>
          <input name="fecha_programada" type="date" required defaultValue={hoy}
            className="w-full px-3 py-2 bg-zinc-900 border border-zinc-700 rounded-lg text-sm text-white focus:outline-none focus:border-amber-500" />
        </div>

        <div>
          <label className="text-[10px] text-zinc-400 uppercase tracking-widest block mb-1">Observaciones</label>
          <textarea name="observaciones" rows={2} placeholder="Instrucciones o notas para el conteo…"
            className="w-full px-3 py-2 bg-zinc-900 border border-zinc-700 rounded-lg text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-amber-500 resize-none" />
        </div>

        <p className="text-[10px] text-zinc-600">
          Se generará un snapshot de las {totalProductosConStock.toLocaleString('es-CO')} referencias con stock al momento de iniciar el conteo.
        </p>

        {error && (
          <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">{error}</p>
        )}

        <div className="flex gap-2 pt-1">
          <button type="submit" disabled={isPending}
            className="flex-1 py-2.5 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-black font-bold rounded-lg text-sm transition-colors">
            {isPending ? 'Creando…' : 'Crear conteo'}
          </button>
          <button type="button" onClick={() => { setOpen(false); setError(null) }}
            className="px-4 py-2.5 bg-zinc-900 border border-zinc-700 text-zinc-400 hover:text-white rounded-lg text-sm transition-colors">
            Cancelar
          </button>
        </div>
      </form>
    </div>
  )
}
