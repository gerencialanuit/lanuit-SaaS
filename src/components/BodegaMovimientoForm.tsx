'use client'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { crearMovimiento } from '@/app/actions'

const TIPOS = [
  { value: 'ENTRADA', label: 'Entrada', icon: '📥', color: 'border-green-500 text-green-400 bg-green-500/10' },
  { value: 'SALIDA',  label: 'Salida',  icon: '📤', color: 'border-red-500   text-red-400   bg-red-500/10'   },
  { value: 'AJUSTE',  label: 'Ajuste',  icon: '✏️',  color: 'border-amber-500 text-amber-400 bg-amber-500/10' },
]

export default function BodegaMovimientoForm() {
  const [tipo,       setTipo]       = useState('ENTRADA')
  const [referencia, setReferencia] = useState('')
  const [cantidad,   setCantidad]   = useState('')
  const [fecha,      setFecha]      = useState(new Date().toISOString().split('T')[0])
  const [context,    setContext]     = useState('')
  const [exito,      setExito]      = useState(false)
  const [error,      setError]      = useState<string | null>(null)
  const [isPending,  startTransition] = useTransition()
  const router = useRouter()

  function reset() {
    setReferencia(''); setCantidad(''); setContext(''); setError(null)
    setFecha(new Date().toISOString().split('T')[0])
  }

  function submit() {
    setError(null); setExito(false)
    if (!referencia.trim()) { setError('La referencia es requerida'); return }
    const cant = parseFloat(cantidad)
    if (!cant || cant <= 0) { setError('Ingresa una cantidad válida'); return }

    const fd = new FormData()
    fd.set('tipo_movimiento', tipo)
    fd.set('referencia', referencia.trim().toUpperCase())
    fd.set('cantidad', String(cant))
    fd.set('fecha', fecha)
    fd.set('context', context.trim() || `Movimiento desde app bodega`)

    startTransition(async () => {
      try {
        await crearMovimiento(fd)
        setExito(true)
        reset()
        router.refresh()
      } catch (e: any) {
        setError(e.message)
      }
    })
  }

  return (
    <div className="space-y-5">

      {/* Tipo */}
      <div className="grid grid-cols-3 gap-2">
        {TIPOS.map(t => (
          <button
            key={t.value}
            onClick={() => setTipo(t.value)}
            className={`py-4 rounded-2xl border-2 flex flex-col items-center gap-1.5 transition-colors active:scale-95 ${
              tipo === t.value ? t.color + ' border-2' : 'border-zinc-800 text-zinc-500 bg-zinc-900'
            }`}
          >
            <span className="text-2xl">{t.icon}</span>
            <span className="text-xs font-bold">{t.label}</span>
          </button>
        ))}
      </div>

      {/* Referencia */}
      <div>
        <label className="text-[10px] text-zinc-400 uppercase tracking-widest block mb-1.5">Referencia</label>
        <div className="flex gap-2">
          <input
            type="text"
            value={referencia}
            onChange={e => setReferencia(e.target.value.toUpperCase())}
            placeholder="ej. T25000"
            className="flex-1 px-4 py-3.5 bg-zinc-900 border border-zinc-700 rounded-xl text-base text-white font-mono focus:outline-none focus:border-amber-500"
            autoComplete="off"
          />
          <button
            onClick={() => router.push(`/bodega/stock?ref=${encodeURIComponent(referencia.trim())}`)}
            disabled={!referencia.trim()}
            className="px-3.5 py-3.5 bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 rounded-xl text-zinc-400 transition-colors disabled:opacity-30"
            title="Verificar stock"
          >
            🔍
          </button>
        </div>
      </div>

      {/* Cantidad */}
      <div>
        <label className="text-[10px] text-zinc-400 uppercase tracking-widest block mb-1.5">Cantidad</label>
        <input
          type="number"
          value={cantidad}
          onChange={e => setCantidad(e.target.value)}
          placeholder="0"
          min="0.01"
          step="0.01"
          className="w-full px-4 py-3.5 bg-zinc-900 border border-zinc-700 rounded-xl text-2xl text-white font-mono text-right focus:outline-none focus:border-amber-500"
          inputMode="decimal"
        />
      </div>

      {/* Fecha */}
      <div>
        <label className="text-[10px] text-zinc-400 uppercase tracking-widest block mb-1.5">Fecha</label>
        <input
          type="date"
          value={fecha}
          onChange={e => setFecha(e.target.value)}
          className="w-full px-4 py-3 bg-zinc-900 border border-zinc-700 rounded-xl text-base text-white focus:outline-none focus:border-amber-500"
        />
      </div>

      {/* Contexto */}
      <div>
        <label className="text-[10px] text-zinc-400 uppercase tracking-widest block mb-1.5">Contexto / nota (opcional)</label>
        <input
          type="text"
          value={context}
          onChange={e => setContext(e.target.value)}
          placeholder="ej. Recepción OC-001, Despacho pedido..."
          className="w-full px-4 py-3 bg-zinc-900 border border-zinc-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-500"
        />
      </div>

      {error && (
        <div className="bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-3">
          <p className="text-red-400 text-sm">{error}</p>
        </div>
      )}

      {exito && (
        <div className="bg-green-500/10 border border-green-500/20 rounded-xl px-4 py-3 flex items-center gap-3">
          <span className="text-2xl">✅</span>
          <p className="text-green-400 text-sm font-bold">Movimiento registrado correctamente</p>
        </div>
      )}

      <button
        onClick={submit}
        disabled={isPending}
        className={`w-full py-4 text-base font-black rounded-2xl transition-colors active:scale-95 disabled:opacity-50 ${
          tipo === 'ENTRADA' ? 'bg-green-500 hover:bg-green-400 text-black' :
          tipo === 'SALIDA'  ? 'bg-red-500   hover:bg-red-400   text-white' :
                               'bg-amber-500 hover:bg-amber-400 text-black'
        }`}
      >
        {isPending ? 'Registrando…' : `Registrar ${tipo.toLowerCase()}`}
      </button>

    </div>
  )
}
