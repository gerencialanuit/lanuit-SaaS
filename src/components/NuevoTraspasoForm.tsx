'use client'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { crearTraspaso } from '@/app/actions'

type Producto = {
  referencia:    string
  descripcion:   string | null
  linea:         string | null
  unidad_medida: string | null
  stock:         number
}

type Ubicacion = {
  codigo: string
  nombre: string | null
  tipo:   string | null
}

export default function NuevoTraspasoForm({
  productos,
  ubicaciones,
}: {
  productos:  Producto[]
  ubicaciones: Ubicacion[]
}) {
  const router             = useRouter()
  const [isPending, start] = useTransition()
  const [error, setError]  = useState<string | null>(null)

  // Campos
  const [referencia, setReferencia]   = useState('')
  const [cantidad,   setCantidad]     = useState('')
  const [origen,     setOrigen]       = useState('')
  const [destino,    setDestino]      = useState('')
  const [motivo,     setMotivo]       = useState('')
  const [solicitado, setSolicitado]   = useState('')
  const [obs,        setObs]          = useState('')

  const prodSel = productos.find(p => p.referencia === referencia)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)

    const cant = parseFloat(cantidad.replace(',', '.'))
    if (!referencia) return setError('Selecciona una referencia')
    if (!cant || cant <= 0) return setError('Cantidad inválida')
    if (!origen)  return setError('Selecciona ubicación de origen')
    if (!destino) return setError('Selecciona ubicación de destino')
    if (origen === destino) return setError('Origen y destino deben ser diferentes')

    start(async () => {
      try {
        const result = await crearTraspaso({
          referencia,
          descripcion:      prodSel?.descripcion ?? undefined,
          cantidad:         cant,
          ubicacion_origen:  origen,
          ubicacion_destino: destino,
          motivo:           motivo || undefined,
          solicitado_por:   solicitado || undefined,
          observaciones:    obs || undefined,
        })
        router.push(`/inventario/traspasos/${result.id}`)
      } catch (e: any) {
        setError(e.message ?? 'Error al crear el traspaso')
      }
    })
  }

  return (
    <form onSubmit={handleSubmit} className="bg-zinc-950 border border-zinc-800 rounded-xl p-6 space-y-5">

      {/* Referencia */}
      <div>
        <label className="text-xs font-semibold text-zinc-400 block mb-1.5">
          Referencia <span className="text-red-400">*</span>
        </label>
        <select value={referencia} onChange={e => setReferencia(e.target.value)} required
          className="w-full px-3 py-2 bg-zinc-900 border border-zinc-700 rounded-lg text-sm text-white focus:outline-none focus:border-amber-500/50">
          <option value="">Selecciona un producto…</option>
          {productos.map(p => (
            <option key={p.referencia} value={p.referencia}>
              {p.referencia} — {p.descripcion ?? ''} {p.stock > 0 ? `(disp. ${p.stock.toLocaleString('es-CO')})` : '(sin stock)'}
            </option>
          ))}
        </select>
        {prodSel && (
          <p className="text-[10px] text-zinc-400 mt-1">
            Línea: {prodSel.linea ?? '—'} · Stock disponible: <span className="text-white font-semibold">{prodSel.stock.toLocaleString('es-CO')} {prodSel.unidad_medida ?? ''}</span>
          </p>
        )}
      </div>

      {/* Cantidad */}
      <div>
        <label className="text-xs font-semibold text-zinc-400 block mb-1.5">
          Cantidad a traspasar <span className="text-red-400">*</span>
        </label>
        <input
          type="number" min="0.01" step="any"
          value={cantidad} onChange={e => setCantidad(e.target.value)} required
          placeholder="0"
          className="w-full px-3 py-2 bg-zinc-900 border border-zinc-700 rounded-lg text-sm text-white focus:outline-none focus:border-amber-500/50"
        />
        {prodSel && cantidad && Number(cantidad) > prodSel.stock && (
          <p className="text-[10px] text-orange-400 mt-1">⚠️ La cantidad supera el stock disponible ({prodSel.stock.toLocaleString('es-CO')})</p>
        )}
      </div>

      {/* Origen / Destino */}
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="text-xs font-semibold text-zinc-400 block mb-1.5">
            Ubicación origen <span className="text-red-400">*</span>
          </label>
          <select value={origen} onChange={e => setOrigen(e.target.value)} required
            className="w-full px-3 py-2 bg-zinc-900 border border-zinc-700 rounded-lg text-sm text-white focus:outline-none focus:border-amber-500/50">
            <option value="">Selecciona origen…</option>
            {ubicaciones.map(u => (
              <option key={u.codigo} value={u.codigo} disabled={u.codigo === destino}>
                {u.codigo}{u.nombre ? ` — ${u.nombre}` : ''}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="text-xs font-semibold text-zinc-400 block mb-1.5">
            Ubicación destino <span className="text-red-400">*</span>
          </label>
          <select value={destino} onChange={e => setDestino(e.target.value)} required
            className="w-full px-3 py-2 bg-zinc-900 border border-zinc-700 rounded-lg text-sm text-white focus:outline-none focus:border-amber-500/50">
            <option value="">Selecciona destino…</option>
            {ubicaciones.map(u => (
              <option key={u.codigo} value={u.codigo} disabled={u.codigo === origen}>
                {u.codigo}{u.nombre ? ` — ${u.nombre}` : ''}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Motivo */}
      <div>
        <label className="text-xs font-semibold text-zinc-400 block mb-1.5">Motivo del traspaso</label>
        <select value={motivo} onChange={e => setMotivo(e.target.value)}
          className="w-full px-3 py-2 bg-zinc-900 border border-zinc-700 rounded-lg text-sm text-white focus:outline-none focus:border-amber-500/50">
          <option value="">Sin motivo específico</option>
          <option>Reabastecimiento de bodega</option>
          <option>Consolidación de stock</option>
          <option>Rotación de inventario</option>
          <option>Corrección de ubicación</option>
          <option>Devolución a bodega principal</option>
          <option>Preparación para despacho</option>
          <option>Otro</option>
        </select>
      </div>

      {/* Solicitado por */}
      <div>
        <label className="text-xs font-semibold text-zinc-400 block mb-1.5">Solicitado por</label>
        <input value={solicitado} onChange={e => setSolicitado(e.target.value)}
          placeholder="Nombre del solicitante"
          className="w-full px-3 py-2 bg-zinc-900 border border-zinc-700 rounded-lg text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-amber-500/50"
        />
      </div>

      {/* Observaciones */}
      <div>
        <label className="text-xs font-semibold text-zinc-400 block mb-1.5">Observaciones</label>
        <textarea value={obs} onChange={e => setObs(e.target.value)} rows={2}
          placeholder="Comentarios adicionales…"
          className="w-full px-3 py-2 bg-zinc-900 border border-zinc-700 rounded-lg text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-amber-500/50 resize-none"
        />
      </div>

      {/* Error */}
      {error && (
        <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">
          {error}
        </p>
      )}

      {/* Botones */}
      <div className="flex items-center justify-between pt-2">
        <button type="button" onClick={() => history.back()}
          className="px-4 py-2 text-sm text-zinc-400 hover:text-white border border-zinc-700 rounded-lg transition-colors">
          Cancelar
        </button>
        <button type="submit" disabled={isPending}
          className="px-6 py-2 bg-amber-500 hover:bg-amber-400 text-black text-sm font-bold rounded-lg transition-colors disabled:opacity-50">
          {isPending ? 'Creando…' : 'Crear Solicitud de Traspaso'}
        </button>
      </div>
    </form>
  )
}
