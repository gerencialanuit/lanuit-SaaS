'use client'
import { useState, useMemo, useTransition } from 'react'
import type { Serial } from '@/app/inventario/seriales/page'
import { actualizarEstadoSerial } from '@/app/actions'

type EstadoSerial = 'Disponible' | 'Despachado' | 'Dañado' | 'En Reparación' | 'Baja'

const ESTADO_STYLES: Record<EstadoSerial, string> = {
  Disponible:      'bg-green-500/15 border border-green-500/30 text-green-400',
  Despachado:      'bg-blue-500/15 border border-blue-500/30 text-blue-400',
  Dañado:          'bg-red-500/15 border border-red-500/30 text-red-400',
  'En Reparación': 'bg-yellow-500/15 border border-yellow-500/30 text-yellow-400',
  Baja:            'bg-zinc-800 border border-zinc-700 text-zinc-500',
}

const fmtFecha = (iso: string) =>
  new Date(iso + 'T00:00:00').toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' })

export default function SerialesTabla({ seriales }: { seriales: Serial[] }) {
  const [busqueda,     setBusqueda]     = useState('')
  const [filtroEstado, setFiltroEstado] = useState<'Todos' | EstadoSerial>('Todos')
  const [pendingId,    setPendingId]    = useState<string | null>(null)
  const [isPending,    startTransition] = useTransition()

  const filtrados = useMemo(() => seriales.filter(s => {
    if (filtroEstado !== 'Todos' && s.estado !== filtroEstado) return false
    if (busqueda) {
      const q = busqueda.toLowerCase()
      return (
        s.numero_serie.toLowerCase().includes(q) ||
        s.referencia.toLowerCase().includes(q) ||
        (s.descripcion_producto ?? '').toLowerCase().includes(q) ||
        (s.marca ?? '').toLowerCase().includes(q) ||
        (s.ubicacion ?? '').toLowerCase().includes(q)
      )
    }
    return true
  }), [seriales, filtroEstado, busqueda])

  async function handleCambioEstado(serialId: string, nuevoEstado: EstadoSerial) {
    setPendingId(serialId)
    startTransition(async () => {
      try {
        await actualizarEstadoSerial({ serial_id: serialId, estado: nuevoEstado })
      } catch (e: any) {
        alert('Error: ' + e.message)
      } finally {
        setPendingId(null)
      }
    })
  }

  return (
    <div className="space-y-4">

      {/* Filtros */}
      <div className="flex flex-wrap gap-3 items-center">
        <input
          value={busqueda}
          onChange={e => setBusqueda(e.target.value)}
          placeholder="Buscar número de serie, referencia, marca, ubicación…"
          className="flex-1 min-w-[260px] bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-amber-500"
        />
        <div className="flex flex-wrap gap-1">
          {(['Todos', 'Disponible', 'Despachado', 'Dañado', 'En Reparación', 'Baja'] as const).map(e => (
            <button key={e} onClick={() => setFiltroEstado(e)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                filtroEstado === e ? 'bg-amber-500 text-black' : 'bg-zinc-900 border border-zinc-700 text-zinc-400 hover:text-white'
              }`}>
              {e}
            </button>
          ))}
        </div>
        <span className="text-zinc-600 text-xs ml-auto">{filtrados.length} seriales</span>
      </div>

      {/* Tabla */}
      <div className="bg-zinc-950 border border-zinc-800 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-zinc-500 uppercase tracking-wider border-b border-zinc-800 bg-zinc-900/40">
                <th className="text-left px-4 py-3">Número de Serie</th>
                <th className="text-left px-4 py-3">Referencia</th>
                <th className="text-left px-4 py-3">Descripción</th>
                <th className="text-left px-3 py-3">Ubicación</th>
                <th className="text-left px-4 py-3">Ingreso</th>
                <th className="text-center px-4 py-3">Estado</th>
                <th className="text-left px-4 py-3">Notas</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/50">
              {filtrados.map(s => (
                <tr key={s.id} className="hover:bg-zinc-900/40 transition-colors">
                  <td className="px-4 py-2.5 font-mono font-bold text-amber-400 text-sm">{s.numero_serie}</td>
                  <td className="px-4 py-2.5 font-mono text-zinc-300">{s.referencia}</td>
                  <td className="px-4 py-2.5 text-white max-w-[200px]">
                    <div>
                      <span className="block truncate" title={s.descripcion_producto ?? ''}>{s.descripcion_producto ?? '—'}</span>
                      {s.marca && <span className="text-zinc-500 text-[10px]">{s.marca}</span>}
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-zinc-400">{s.ubicacion ?? '—'}</td>
                  <td className="px-4 py-2.5 text-zinc-400">{fmtFecha(s.fecha_ingreso)}</td>
                  <td className="px-4 py-2.5 text-center">
                    <select
                      value={s.estado}
                      disabled={isPending && pendingId === s.id}
                      onChange={e => handleCambioEstado(s.id, e.target.value as EstadoSerial)}
                      className={`text-[10px] font-bold px-2 py-1 rounded-full border cursor-pointer focus:outline-none bg-transparent transition-opacity
                        ${isPending && pendingId === s.id ? 'opacity-50' : ''}
                        ${ESTADO_STYLES[s.estado]}
                      `}
                    >
                      <option value="Disponible">Disponible</option>
                      <option value="Despachado">Despachado</option>
                      <option value="Dañado">Dañado</option>
                      <option value="En Reparación">En Reparación</option>
                      <option value="Baja">Baja</option>
                    </select>
                  </td>
                  <td className="px-4 py-2.5 text-zinc-500 max-w-[160px]">
                    <span className="block truncate" title={s.notas ?? ''}>{s.notas ?? '—'}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {filtrados.length === 0 && (
          <div className="py-16 text-center">
            <p className="text-zinc-500">
              {seriales.length === 0
                ? 'No hay números de serie registrados aún. Se asignan al recibir mercancía en Órdenes de Compra.'
                : 'Sin resultados para el filtro aplicado'}
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
