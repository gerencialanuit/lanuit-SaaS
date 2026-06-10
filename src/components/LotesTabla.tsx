'use client'
import { useState, useMemo, useTransition } from 'react'
import type { Lote } from '@/app/inventario/lotes/page'
import { actualizarEstadoLote } from '@/app/actions'

type EstadoLote = 'Activo' | 'Agotado' | 'Vencido' | 'Cuarentena'

const ESTADO_STYLES: Record<EstadoLote, string> = {
  Activo:      'bg-green-500/15 border border-green-500/30 text-green-400',
  Agotado:     'bg-zinc-800 border border-zinc-700 text-zinc-400',
  Vencido:     'bg-red-500/15 border border-red-500/30 text-red-400',
  Cuarentena:  'bg-yellow-500/15 border border-yellow-500/30 text-yellow-400',
}

const fmtFecha = (iso: string | null) =>
  iso ? new Date(iso + 'T00:00:00').toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'

const fmtNum = (n: number) => n.toLocaleString('es-CO', { maximumFractionDigits: 2 })

function VencimientoBadge({ dias }: { dias: number | null }) {
  if (dias === null) return <span className="text-zinc-600">Sin fecha</span>
  if (dias < 0)     return <span className="text-red-400 font-semibold text-[10px] bg-red-500/15 border border-red-500/30 px-2 py-0.5 rounded-full">Vencido {Math.abs(dias)}d</span>
  if (dias === 0)   return <span className="text-red-400 font-bold text-[10px] bg-red-500/15 border border-red-500/30 px-2 py-0.5 rounded-full">Hoy</span>
  if (dias <= 7)    return <span className="text-red-400 font-semibold text-[10px] bg-red-500/15 border border-red-500/30 px-2 py-0.5 rounded-full">{dias}d</span>
  if (dias <= 30)   return <span className="text-amber-400 font-semibold text-[10px] bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 rounded-full">{dias}d</span>
  return <span className="text-zinc-400 text-[10px]">{dias}d</span>
}

function PctBar({ actual, inicial }: { actual: number; inicial: number }) {
  const pct = inicial > 0 ? Math.min((actual / inicial) * 100, 100) : 0
  const color = pct >= 75 ? 'bg-green-500' : pct >= 30 ? 'bg-amber-500' : 'bg-red-500'
  return (
    <div className="flex items-center gap-2">
      <div className="w-14 bg-zinc-800 rounded-full h-1.5 overflow-hidden">
        <div className={`h-full ${color} rounded-full`} style={{ width: `${pct}%` }} />
      </div>
      <span className="text-zinc-400 text-[10px] w-8 text-right">{pct.toFixed(0)}%</span>
    </div>
  )
}

export default function LotesTabla({ lotes }: { lotes: Lote[] }) {
  const [busqueda,     setBusqueda]     = useState('')
  const [filtroEstado, setFiltroEstado] = useState<'Todos' | EstadoLote>('Todos')
  const [filtroVenc,   setFiltroVenc]   = useState<'todos' | 'proximos' | 'vencidos'>('todos')
  const [pendingId,    setPendingId]    = useState<string | null>(null)
  const [isPending,    startTransition] = useTransition()

  const filtrados = useMemo(() => lotes.filter(l => {
    if (filtroEstado !== 'Todos' && l.estado !== filtroEstado) return false
    if (filtroVenc === 'proximos' && (l.dias_vencimiento == null || l.dias_vencimiento < 0 || l.dias_vencimiento > 30)) return false
    if (filtroVenc === 'vencidos' && (l.dias_vencimiento == null || l.dias_vencimiento >= 0)) return false
    if (busqueda) {
      const q = busqueda.toLowerCase()
      return (
        l.numero_lote.toLowerCase().includes(q) ||
        l.referencia.toLowerCase().includes(q) ||
        (l.descripcion_producto ?? '').toLowerCase().includes(q) ||
        (l.marca ?? '').toLowerCase().includes(q) ||
        (l.ubicacion ?? '').toLowerCase().includes(q)
      )
    }
    return true
  }), [lotes, filtroEstado, filtroVenc, busqueda])

  async function handleCambioEstado(loteId: string, nuevoEstado: EstadoLote) {
    setPendingId(loteId)
    startTransition(async () => {
      try {
        await actualizarEstadoLote({ lote_id: loteId, estado: nuevoEstado })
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
          placeholder="Buscar lote, referencia, marca, ubicación…"
          className="flex-1 min-w-[240px] bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-amber-500"
        />
        <div className="flex gap-1">
          {(['Todos', 'Activo', 'Agotado', 'Vencido', 'Cuarentena'] as const).map(e => (
            <button key={e} onClick={() => setFiltroEstado(e)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                filtroEstado === e ? 'bg-amber-500 text-black' : 'bg-zinc-900 border border-zinc-700 text-zinc-400 hover:text-white'
              }`}>
              {e}
            </button>
          ))}
        </div>
        <div className="flex gap-1">
          {([
            { key: 'todos',    label: 'Todos' },
            { key: 'proximos', label: '⚠ Próx. vencer' },
            { key: 'vencidos', label: '🔴 Vencidos' },
          ] as const).map(f => (
            <button key={f.key} onClick={() => setFiltroVenc(f.key)}
              className={`px-3 py-1.5 rounded-lg text-xs transition-all ${
                filtroVenc === f.key ? 'bg-amber-500 text-black font-bold' : 'bg-zinc-900 border border-zinc-700 text-zinc-400 hover:text-white'
              }`}>
              {f.label}
            </button>
          ))}
        </div>
        <span className="text-zinc-600 text-xs ml-auto">{filtrados.length} lotes</span>
      </div>

      {/* Tabla */}
      <div className="bg-zinc-950 border border-zinc-800 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-zinc-500 uppercase tracking-wider border-b border-zinc-800 bg-zinc-900/40">
                <th className="text-left px-4 py-3">Lote</th>
                <th className="text-left px-4 py-3">Referencia</th>
                <th className="text-left px-4 py-3">Descripción</th>
                <th className="text-left px-3 py-3">Ubicación</th>
                <th className="text-right px-4 py-3">Inicial</th>
                <th className="text-right px-4 py-3">Actual</th>
                <th className="text-left px-4 py-3">Consumo</th>
                <th className="text-left px-4 py-3">Ingreso</th>
                <th className="text-left px-4 py-3">Vence en</th>
                <th className="text-center px-4 py-3">Estado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/50">
              {filtrados.map(l => (
                <tr key={l.id} className="hover:bg-zinc-900/40 transition-colors group">
                  <td className="px-4 py-2.5 font-mono font-bold text-amber-400">{l.numero_lote}</td>
                  <td className="px-4 py-2.5 font-mono text-sm text-zinc-300">{l.referencia}</td>
                  <td className="px-4 py-2.5 text-white max-w-[180px]">
                    <div>
                      <span className="block truncate" title={l.descripcion_producto ?? ''}>{l.descripcion_producto ?? '—'}</span>
                      {l.marca && <span className="text-zinc-500 text-[10px]">{l.marca}</span>}
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-zinc-400">{l.ubicacion ?? '—'}</td>
                  <td className="px-4 py-2.5 text-right font-mono text-zinc-400 tabular-nums">{fmtNum(l.cantidad_inicial)}</td>
                  <td className="px-4 py-2.5 text-right font-mono font-bold text-white tabular-nums">{fmtNum(l.cantidad_actual)}</td>
                  <td className="px-4 py-2.5">
                    <PctBar actual={l.cantidad_actual} inicial={l.cantidad_inicial} />
                  </td>
                  <td className="px-4 py-2.5 text-zinc-400">{fmtFecha(l.fecha_ingreso)}</td>
                  <td className="px-4 py-2.5">
                    <div>
                      <VencimientoBadge dias={l.dias_vencimiento} />
                      {l.fecha_vencimiento && (
                        <div className="text-zinc-600 text-[10px] mt-0.5">{fmtFecha(l.fecha_vencimiento)}</div>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-2.5 text-center">
                    <select
                      value={l.estado}
                      disabled={isPending && pendingId === l.id}
                      onChange={e => handleCambioEstado(l.id, e.target.value as EstadoLote)}
                      className={`text-[10px] font-bold px-2 py-1 rounded-full border cursor-pointer focus:outline-none bg-transparent transition-opacity
                        ${isPending && pendingId === l.id ? 'opacity-50' : ''}
                        ${ESTADO_STYLES[l.estado]}
                      `}
                    >
                      <option value="Activo">Activo</option>
                      <option value="Agotado">Agotado</option>
                      <option value="Vencido">Vencido</option>
                      <option value="Cuarentena">Cuarentena</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {filtrados.length === 0 && (
          <div className="py-16 text-center">
            <p className="text-zinc-500">
              {lotes.length === 0
                ? 'No hay lotes registrados aún. Los lotes se asignan al recibir mercancía en Órdenes de Compra.'
                : 'Sin resultados para el filtro aplicado'}
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
