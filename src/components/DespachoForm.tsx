'use client'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { crearDespacho } from '@/app/actions'

type LineaFSM = {
  id:              string
  referencia:      string
  descripcion:     string | null
  cantidad:        number
  estado_linea:    string
  ubicacion_origen?: string | null
}

type Props = {
  pedidoId:       string
  numeroFSM:      string
  nombreProyecto: string
  lineas:         LineaFSM[]
}

const TIPOS = [
  {
    value: 'Interno',
    icon:  '🚛',
    label: 'Transporte Propio',
    desc:  'Conductor y vehículo de la empresa',
  },
  {
    value: 'Externo',
    icon:  '📦',
    label: 'Operador Logístico',
    desc:  'Empresa de transporte o mensajería externa',
  },
] as const

export default function DespachoForm({ pedidoId, numeroFSM, nombreProyecto, lineas }: Props) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [selected, setSelected] = useState<Set<string>>(
    new Set(lineas.filter(l => l.estado_linea === 'RESERVADO').map(l => l.id))
  )
  const [tipo, setTipo] = useState<'Interno' | 'Externo'>('Externo')
  const [obs, setObs]   = useState('')
  const [error, setError] = useState<string | null>(null)

  const lineasReservadas = lineas.filter(l => l.estado_linea === 'RESERVADO')

  function toggle(id: string) {
    setSelected(prev => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })
  }

  function toggleAll() {
    if (selected.size === lineasReservadas.length) {
      setSelected(new Set())
    } else {
      setSelected(new Set(lineasReservadas.map(l => l.id)))
    }
  }

  function handleSubmit() {
    if (selected.size === 0) { setError('Selecciona al menos una línea para despachar'); return }
    setError(null)

    const lineasSeleccionadas = lineas
      .filter(l => selected.has(l.id))
      .map(l => ({
        pedido_detalle_id: l.id,
        referencia:        l.referencia,
        descripcion:       l.descripcion,
        cantidad:          l.cantidad,
        ubicacion_origen:  l.ubicacion_origen ?? null,
      }))

    startTransition(async () => {
      try {
        const { id } = await crearDespacho({
          pedido_id:     pedidoId,
          lineas:        lineasSeleccionadas,
          tipo_despacho: tipo,
          observaciones: obs,
        })
        router.push(`/ventas/despachos/${id}`)
      } catch (e: any) {
        setError(e.message ?? 'Error creando despacho')
      }
    })
  }

  return (
    <div className="space-y-5">

      {/* FSM info */}
      <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-4">
        <p className="text-[10px] text-zinc-500 uppercase tracking-widest mb-1">Solicitud de Material</p>
        <p className="text-lg font-bold font-mono text-amber-400">{numeroFSM}</p>
        <p className="text-sm text-zinc-400 mt-0.5">{nombreProyecto}</p>
      </div>

      {/* Tipo de despacho */}
      <div>
        <p className="text-[10px] font-semibold text-zinc-500 uppercase tracking-widest mb-2">Tipo de despacho</p>
        <div className="grid grid-cols-2 gap-3">
          {TIPOS.map(t => (
            <button
              key={t.value}
              type="button"
              onClick={() => setTipo(t.value)}
              className={`
                flex items-start gap-3 p-4 rounded-xl border text-left transition-all
                ${tipo === t.value
                  ? 'border-amber-500/60 bg-amber-500/10'
                  : 'border-zinc-800 bg-zinc-950 hover:border-zinc-600'}
              `}
            >
              <span className="text-xl mt-0.5">{t.icon}</span>
              <div>
                <p className={`text-sm font-semibold ${tipo === t.value ? 'text-amber-400' : 'text-white'}`}>
                  {t.label}
                </p>
                <p className="text-xs text-zinc-500 mt-0.5">{t.desc}</p>
              </div>
              {tipo === t.value && (
                <span className="ml-auto mt-0.5 w-4 h-4 rounded-full bg-amber-500 flex items-center justify-center shrink-0">
                  <span className="w-2 h-2 rounded-full bg-black" />
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Selección de líneas */}
      <div className="bg-zinc-950 border border-zinc-800 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-zinc-800 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-white">Líneas a despachar</h2>
            <p className="text-xs text-zinc-500 mt-0.5">Solo se muestran líneas con material RESERVADO en bodega</p>
          </div>
          {lineasReservadas.length > 0 && (
            <button onClick={toggleAll}
              className="text-xs text-zinc-500 hover:text-zinc-300 transition-colors">
              {selected.size === lineasReservadas.length ? 'Deseleccionar todo' : 'Seleccionar todo'}
            </button>
          )}
        </div>

        {lineasReservadas.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-zinc-500 text-sm">No hay líneas en estado RESERVADO para esta FSM.</p>
            <p className="text-zinc-600 text-xs mt-1">El material debe estar reservado antes de crear un despacho.</p>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-zinc-800 text-[10px] text-zinc-500 uppercase tracking-widest">
                <th className="p-3 w-10">
                  <input type="checkbox"
                    checked={selected.size === lineasReservadas.length}
                    onChange={toggleAll}
                    className="accent-amber-500" />
                </th>
                <th className="p-3 text-left">Referencia</th>
                <th className="p-3 text-left">Descripción</th>
                <th className="p-3 text-right">Cantidad</th>
                <th className="p-3 text-left">Ubicación</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/60">
              {lineasReservadas.map(l => {
                const checked = selected.has(l.id)
                return (
                  <tr key={l.id}
                    onClick={() => toggle(l.id)}
                    className={`cursor-pointer transition-colors ${checked ? 'bg-amber-500/5' : 'hover:bg-zinc-900/40'}`}>
                    <td className="p-3 text-center">
                      <input type="checkbox" checked={checked} onChange={() => toggle(l.id)}
                        onClick={e => e.stopPropagation()}
                        className="accent-amber-500" />
                    </td>
                    <td className="p-3">
                      <span className={`font-mono text-xs font-semibold ${checked ? 'text-amber-400' : 'text-zinc-400'}`}>
                        {l.referencia}
                      </span>
                    </td>
                    <td className="p-3 text-zinc-300 text-xs max-w-[200px] truncate">{l.descripcion ?? '—'}</td>
                    <td className="p-3 text-right font-semibold text-white">{l.cantidad}</td>
                    <td className="p-3 text-xs text-zinc-500">{l.ubicacion_origen ?? '—'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Resumen selección */}
      {selected.size > 0 && (
        <div className="bg-amber-500/10 border border-amber-500/20 rounded-xl px-4 py-3 text-xs text-amber-300">
          {selected.size} línea{selected.size > 1 ? 's' : ''} seleccionada{selected.size > 1 ? 's' : ''} para despachar
          {' · '}
          <span className="font-semibold">
            {tipo === 'Interno' ? '🚛 Transporte propio' : '📦 Operador logístico'}
          </span>
        </div>
      )}

      {/* Observaciones */}
      <div>
        <label className="text-[10px] font-semibold text-zinc-500 uppercase tracking-widest">Observaciones del despacho (opcional)</label>
        <textarea value={obs} onChange={e => setObs(e.target.value)} rows={2}
          placeholder="Instrucciones especiales de embalaje, manejo, etc."
          className="w-full mt-1 px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-zinc-600 resize-none" />
      </div>

      {/* Error */}
      {error && (
        <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-xl px-3 py-2">{error}</p>
      )}

      {/* Acciones */}
      <div className="flex gap-3">
        <button
          onClick={handleSubmit}
          disabled={isPending || selected.size === 0}
          className="flex-1 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 disabled:cursor-not-allowed text-black text-sm font-bold transition-colors"
        >
          {isPending ? 'Creando despacho…' : `Crear Despacho (${selected.size} línea${selected.size !== 1 ? 's' : ''})`}
        </button>
        <button onClick={() => router.back()}
          className="px-5 py-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-400 text-sm transition-colors">
          Cancelar
        </button>
      </div>
    </div>
  )
}
