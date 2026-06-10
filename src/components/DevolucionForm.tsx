'use client'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { crearDevolucion } from '@/app/actions'

type Linea = {
  id:                  string
  referencia:          string
  descripcion:         string | null
  cantidad_despachada: number
}

type Props = {
  despachoId:       string
  pedidoId:         string
  lineas:           Linea[]
  numeroDespacho:   string
}

const ESTADOS_PRODUCTO = ['Bueno', 'Dañado', 'Incompleto'] as const

const CAUSAS_DEVOLUCION = [
  'Selecciona una causa…',
  'Material incorrecto despachado',
  'Exceso de cantidad enviada',
  'Daño en tránsito',
  'Defecto de fábrica',
  'Cambio de especificaciones del proyecto',
  'Material no solicitado',
  'Error de empaque o embalaje',
  'Proyecto cancelado o suspendido',
  'Cliente rechazó el material',
  'Duplicado de despacho',
  'Otro',
] as const

export default function DevolucionForm({ despachoId, pedidoId, lineas, numeroDespacho }: Props) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [show, setShow] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Selección de líneas: map id → { checked, cantidad, estadoProducto, motivoLinea }
  const [seleccion, setSeleccion] = useState<Record<string, {
    checked:       boolean
    cantidad:      number
    estadoProducto: string
    motivoLinea:   string
  }>>(() =>
    Object.fromEntries(lineas.map(l => [l.id, {
      checked:       false,
      cantidad:      l.cantidad_despachada,
      estadoProducto: 'Bueno',
      motivoLinea:   '',
    }]))
  )

  const [motivo,      setMotivo]      = useState('Selecciona una causa…')
  const [observaciones, setObservaciones] = useState('')

  const lineasSeleccionadas = lineas.filter(l => seleccion[l.id]?.checked)

  function toggleLinea(id: string) {
    setSeleccion(prev => ({
      ...prev,
      [id]: { ...prev[id], checked: !prev[id].checked },
    }))
  }

  function setCantidad(id: string, v: number, max: number) {
    const clamped = Math.max(1, Math.min(v, max))
    setSeleccion(prev => ({ ...prev, [id]: { ...prev[id], cantidad: clamped } }))
  }

  function setEstadoProd(id: string, v: string) {
    setSeleccion(prev => ({ ...prev, [id]: { ...prev[id], estadoProducto: v } }))
  }

  function setMotivoLinea(id: string, v: string) {
    setSeleccion(prev => ({ ...prev, [id]: { ...prev[id], motivoLinea: v } }))
  }

  function handleSubmit() {
    setError(null)
    if (!motivo.trim() || motivo === 'Selecciona una causa…') { setError('Selecciona una causa de devolución'); return }
    if (lineasSeleccionadas.length === 0) { setError('Selecciona al menos una línea'); return }

    const lineasPayload = lineasSeleccionadas.map(l => {
      const s = seleccion[l.id]
      return {
        referencia:        l.referencia,
        descripcion:       l.descripcion ?? undefined,
        cantidad_devuelta: s.cantidad,
        estado_producto:   s.estadoProducto,
        motivo_linea:      s.motivoLinea || undefined,
      }
    })

    startTransition(async () => {
      try {
        const result = await crearDevolucion({
          despacho_id:  despachoId,
          pedido_id:    pedidoId,
          motivo:       motivo.trim(),
          lineas:       lineasPayload,
          observaciones: observaciones || undefined,
        })
        router.push(`/ventas/devoluciones/${result.id}`)
      } catch (e: any) {
        setError(e.message ?? 'Error inesperado')
      }
    })
  }

  if (!show) {
    return (
      <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-white">Devolución de mercancía</h3>
            <p className="text-xs text-zinc-500 mt-0.5">Retorno total o parcial al almacén</p>
          </div>
          <button
            onClick={() => setShow(true)}
            className="text-xs text-red-400 hover:text-red-300 font-semibold transition-colors border border-red-500/30 rounded-lg px-3 py-1.5"
          >
            ↩ Registrar devolución
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="bg-zinc-950 border border-red-500/30 rounded-xl p-4 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-red-400">↩ Nueva Devolución</h3>
        <button onClick={() => { setShow(false); setError(null) }}
          className="text-xs text-zinc-500 hover:text-zinc-300 transition-colors">
          Cancelar
        </button>
      </div>

      {error && (
        <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">{error}</p>
      )}

      {/* Motivo general */}
      <div>
        <label className="text-[10px] text-zinc-500 uppercase tracking-widest">Causa de devolución *</label>
        <select
          value={motivo}
          onChange={e => setMotivo(e.target.value)}
          className={`w-full mt-1 px-3 py-1.5 bg-zinc-900 border rounded-lg text-xs focus:outline-none focus:border-red-500/50
            ${motivo === 'Selecciona una causa…'
              ? 'border-zinc-700 text-zinc-500'
              : 'border-zinc-600 text-white'}`}
        >
          {CAUSAS_DEVOLUCION.map(c => (
            <option
              key={c}
              value={c}
              disabled={c === 'Selecciona una causa…'}
              className={c === 'Selecciona una causa…' ? 'text-zinc-500' : 'text-white bg-zinc-900'}
            >
              {c}
            </option>
          ))}
        </select>
      </div>

      {/* Tabla de líneas */}
      <div className="border border-zinc-800 rounded-lg overflow-hidden">
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-zinc-900 text-[9px] text-zinc-500 uppercase tracking-widest border-b border-zinc-800">
              <th className="px-2 py-2 text-center w-8">✓</th>
              <th className="px-2 py-2 text-left">Referencia</th>
              <th className="px-2 py-2 text-center">Cant.</th>
              <th className="px-2 py-2 text-center w-16">Estado</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800/50">
            {lineas.map(l => {
              const s = seleccion[l.id]
              return (
                <tr key={l.id} className={s.checked ? 'bg-red-500/5' : ''}>
                  <td className="px-2 py-2 text-center">
                    <input
                      type="checkbox"
                      checked={s.checked}
                      onChange={() => toggleLinea(l.id)}
                      className="accent-red-500 cursor-pointer"
                    />
                  </td>
                  <td className="px-2 py-2">
                    <p className="font-mono font-semibold text-amber-400">{l.referencia}</p>
                    <p className="text-zinc-500 truncate max-w-[120px]">{l.descripcion ?? '—'}</p>
                    <p className="text-zinc-600">Despachado: {l.cantidad_despachada}</p>
                  </td>
                  <td className="px-2 py-2 text-center">
                    {s.checked ? (
                      <input
                        type="number"
                        min={1}
                        max={l.cantidad_despachada}
                        value={s.cantidad}
                        onChange={e => setCantidad(l.id, parseInt(e.target.value) || 1, l.cantidad_despachada)}
                        className="w-14 text-center px-1.5 py-1 bg-zinc-900 border border-zinc-700 rounded text-white focus:outline-none focus:border-red-500/50"
                      />
                    ) : (
                      <span className="text-zinc-600">{l.cantidad_despachada}</span>
                    )}
                  </td>
                  <td className="px-2 py-2">
                    {s.checked ? (
                      <select
                        value={s.estadoProducto}
                        onChange={e => setEstadoProd(l.id, e.target.value)}
                        className="w-full px-1.5 py-1 bg-zinc-900 border border-zinc-700 rounded text-white text-xs focus:outline-none"
                      >
                        {ESTADOS_PRODUCTO.map(ep => (
                          <option key={ep} value={ep}>{ep}</option>
                        ))}
                      </select>
                    ) : (
                      <span className="text-zinc-600">—</span>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {/* Observaciones */}
      <div>
        <label className="text-[10px] text-zinc-500 uppercase tracking-widest">Observaciones adicionales</label>
        <textarea
          value={observaciones}
          onChange={e => setObservaciones(e.target.value)}
          rows={2}
          placeholder="Instrucciones de reingreso, novedades…"
          className="w-full mt-1 px-3 py-1.5 bg-zinc-900 border border-zinc-700 rounded-lg text-xs text-white placeholder-zinc-600 focus:outline-none focus:border-zinc-500 resize-none"
        />
      </div>

      {/* Resumen + botón */}
      {lineasSeleccionadas.length > 0 && (
        <div className="text-xs text-zinc-500 bg-zinc-900 rounded-lg px-3 py-2">
          {lineasSeleccionadas.length} referencia{lineasSeleccionadas.length !== 1 ? 's' : ''} seleccionada{lineasSeleccionadas.length !== 1 ? 's' : ''}
          {' · '}
          {lineasSeleccionadas.reduce((acc, l) => acc + seleccion[l.id].cantidad, 0)} unidad{lineasSeleccionadas.reduce((acc, l) => acc + seleccion[l.id].cantidad, 0) !== 1 ? 'es' : ''} a retornar
        </div>
      )}

      <button
        onClick={handleSubmit}
        disabled={isPending || lineasSeleccionadas.length === 0}
        className="w-full py-2.5 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-40 text-white text-xs font-bold transition-colors"
      >
        {isPending ? 'Registrando…' : '↩ Confirmar Devolución'}
      </button>
    </div>
  )
}
