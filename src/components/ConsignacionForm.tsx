'use client'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { crearConsignacion } from '@/app/actions'

type Linea = { referencia: string; cantidad: string; precio: string }

const LINEA_VACIA: Linea = { referencia: '', cantidad: '', precio: '' }

export default function ConsignacionForm() {
  const [open,      setOpen]      = useState(false)
  const [isPending, startTransition] = useTransition()
  const [error,     setError]     = useState<string | null>(null)
  const router = useRouter()

  const [tipo,     setTipo]    = useState<'PROPIA' | 'TERCEROS'>('PROPIA')
  const [tercero,  setTercero] = useState('')
  const [fechaIni, setFechaIni] = useState(new Date().toISOString().split('T')[0])
  const [fechaFin, setFechaFin] = useState('')
  const [condiciones, setCondiciones] = useState('')
  const [obs,      setObs]     = useState('')
  const [lineas,   setLineas]  = useState<Linea[]>([{ ...LINEA_VACIA }])

  function addLinea()    { setLineas(l => [...l, { ...LINEA_VACIA }]) }
  function removeLinea(i: number) { setLineas(l => l.filter((_, j) => j !== i)) }
  function updateLinea(i: number, field: keyof Linea, val: string) {
    setLineas(l => l.map((r, j) => j === i ? { ...r, [field]: val } : r))
  }

  function reset() {
    setTipo('PROPIA'); setTercero(''); setFechaIni(new Date().toISOString().split('T')[0])
    setFechaFin(''); setCondiciones(''); setObs('')
    setLineas([{ ...LINEA_VACIA }]); setError(null)
  }

  function submit() {
    setError(null)
    const lineasValid = lineas.filter(l => l.referencia.trim() && parseFloat(l.cantidad) > 0)
    if (!lineasValid.length) { setError('Agrega al menos una línea válida'); return }
    if (!tercero.trim())     { setError('El tercero es requerido'); return }

    startTransition(async () => {
      try {
        const { id } = await crearConsignacion({
          tipo,
          tercero_nombre:    tercero.trim(),
          fecha_inicio:      fechaIni,
          fecha_fin_estimada: fechaFin || undefined,
          condiciones:       condiciones || undefined,
          observaciones:     obs || undefined,
          lineas: lineasValid.map(l => ({
            referencia:       l.referencia.trim().toUpperCase(),
            cantidad_enviada: parseFloat(l.cantidad),
            precio_unitario:  l.precio ? parseFloat(l.precio) : undefined,
          })),
        })
        reset(); setOpen(false)
        router.push(`/inventario/consignacion/${id}`)
      } catch (e: any) {
        setError(e.message)
      }
    })
  }

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="w-full py-3 bg-amber-500 hover:bg-amber-400 text-black font-bold text-sm rounded-xl transition-colors"
      >
        + Nueva consignación
      </button>
    )
  }

  return (
    <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-5 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-white">Nueva consignación</h3>
        <button onClick={() => { setOpen(false); reset() }} className="text-zinc-600 hover:text-zinc-300 text-lg">✕</button>
      </div>

      {/* Tipo */}
      <div>
        <label className="text-[10px] text-zinc-400 uppercase tracking-widest block mb-1">Tipo</label>
        <div className="flex gap-2">
          {(['PROPIA', 'TERCEROS'] as const).map(t => (
            <button
              key={t}
              onClick={() => setTipo(t)}
              className={`flex-1 py-2 text-xs font-bold rounded-lg border transition-colors ${
                tipo === t
                  ? t === 'PROPIA'
                    ? 'bg-amber-500/20 border-amber-500 text-amber-400'
                    : 'bg-purple-500/20 border-purple-500 text-purple-400'
                  : 'bg-zinc-900 border-zinc-700 text-zinc-500 hover:border-zinc-600'
              }`}
            >
              {t === 'PROPIA' ? '📤 Propia' : '📥 Terceros'}
            </button>
          ))}
        </div>
      </div>

      {/* Tercero */}
      <div>
        <label className="text-[10px] text-zinc-400 uppercase tracking-widest block mb-1">
          {tipo === 'PROPIA' ? 'Cliente' : 'Proveedor'}
        </label>
        <input
          type="text"
          value={tercero}
          onChange={e => setTercero(e.target.value)}
          placeholder={tipo === 'PROPIA' ? 'Nombre del cliente' : 'Nombre del proveedor'}
          className="w-full px-3 py-2 bg-zinc-900 border border-zinc-700 rounded-lg text-sm text-white focus:outline-none focus:border-amber-500"
        />
      </div>

      {/* Fechas */}
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="text-[10px] text-zinc-400 uppercase tracking-widest block mb-1">Fecha inicio</label>
          <input type="date" value={fechaIni} onChange={e => setFechaIni(e.target.value)}
            className="w-full px-3 py-2 bg-zinc-900 border border-zinc-700 rounded-lg text-sm text-white focus:outline-none focus:border-amber-500" />
        </div>
        <div>
          <label className="text-[10px] text-zinc-400 uppercase tracking-widest block mb-1">Fecha límite</label>
          <input type="date" value={fechaFin} onChange={e => setFechaFin(e.target.value)}
            className="w-full px-3 py-2 bg-zinc-900 border border-zinc-700 rounded-lg text-sm text-white focus:outline-none focus:border-amber-500" />
        </div>
      </div>

      {/* Condiciones */}
      <div>
        <label className="text-[10px] text-zinc-400 uppercase tracking-widest block mb-1">Condiciones (opcional)</label>
        <input type="text" value={condiciones} onChange={e => setCondiciones(e.target.value)}
          placeholder="ej. 30 días, 5% comisión"
          className="w-full px-3 py-2 bg-zinc-900 border border-zinc-700 rounded-lg text-sm text-white focus:outline-none focus:border-amber-500" />
      </div>

      {/* Líneas */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <label className="text-[10px] text-zinc-400 uppercase tracking-widest">Líneas de producto</label>
          <button onClick={addLinea} className="text-[10px] text-amber-400 hover:text-amber-300 font-bold">+ Agregar</button>
        </div>
        <div className="space-y-2">
          {lineas.map((l, i) => (
            <div key={i} className="grid grid-cols-[1fr_80px_80px_24px] gap-1.5 items-center">
              <input
                type="text"
                value={l.referencia}
                onChange={e => updateLinea(i, 'referencia', e.target.value.toUpperCase())}
                placeholder="Referencia"
                className="px-2.5 py-1.5 bg-zinc-900 border border-zinc-700 rounded-lg text-xs text-white focus:outline-none focus:border-amber-500 uppercase"
              />
              <input
                type="number"
                value={l.cantidad}
                onChange={e => updateLinea(i, 'cantidad', e.target.value)}
                placeholder="Cant."
                min="0"
                className="px-2.5 py-1.5 bg-zinc-900 border border-zinc-700 rounded-lg text-xs text-white focus:outline-none focus:border-amber-500 text-right"
              />
              <input
                type="number"
                value={l.precio}
                onChange={e => updateLinea(i, 'precio', e.target.value)}
                placeholder="Precio"
                min="0"
                className="px-2.5 py-1.5 bg-zinc-900 border border-zinc-700 rounded-lg text-xs text-white focus:outline-none focus:border-amber-500 text-right"
              />
              <button onClick={() => removeLinea(i)} disabled={lineas.length <= 1}
                className="text-zinc-700 hover:text-red-400 disabled:opacity-20 text-base leading-none transition-colors">
                ✕
              </button>
            </div>
          ))}
        </div>
        <p className="text-[10px] text-zinc-600 mt-1">Cant. = unidades enviadas · Precio = precio de venta (opcional)</p>
      </div>

      {error && (
        <p className="text-red-400 text-xs bg-red-500/10 border border-red-500/20 px-3 py-2 rounded-lg">{error}</p>
      )}

      <div className="flex gap-2">
        <button onClick={() => { setOpen(false); reset() }} disabled={isPending}
          className="flex-1 py-2 text-sm text-zinc-400 border border-zinc-700 rounded-lg hover:text-zinc-200 transition-colors">
          Cancelar
        </button>
        <button onClick={submit} disabled={isPending}
          className="flex-1 py-2 text-sm font-bold bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-black rounded-lg transition-colors">
          {isPending ? 'Creando…' : 'Crear consignación'}
        </button>
      </div>
    </div>
  )
}
