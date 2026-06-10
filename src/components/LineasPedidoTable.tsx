'use client'

import { useState, useRef, useEffect } from 'react'
import Link from 'next/link'
import { actualizarLineaPedido, eliminarLineaPedido, agregarLineaPedido } from '@/app/actions'

interface Linea {
  id: string
  pedido_id: string
  lineal: string | null
  referencia: string
  descripcion: string | null
  marca: string | null
  unidad_medida: string
  cantidad: number
  observaciones: string | null
  updated_at: string | null
  estado_linea: string | null
  cantidad_reservada: number | null
  cantidad_por_comprar: number | null
}

const ESTADO_LINEA_CONFIG: Record<string, { label: string; color: string; dot: string }> = {
  RESERVADO:        { label: 'Reservado',      color: 'bg-green-500/15 text-green-400 border border-green-500/30',   dot: 'bg-green-400' },
  PARCIAL:          { label: 'Parcial',         color: 'bg-amber-500/15 text-amber-400 border border-amber-500/30',   dot: 'bg-amber-400' },
  PENDIENTE_COMPRA: { label: 'Pte. Compra',    color: 'bg-red-500/15 text-red-400 border border-red-500/30',         dot: 'bg-red-400' },
  PENDIENTE:        { label: 'Pendiente',       color: 'bg-zinc-700 text-zinc-400 border border-zinc-600',            dot: 'bg-zinc-500' },
}

interface Sugerencia {
  referencia: string
  descripcion: string
  marca: string
  unidad_medida: string
  cantidad_disponible: number
}

function fmtFecha(val: string | null) {
  if (!val) return '—'
  const d = new Date(val)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

// ── Buscador de referencia con autocomplete ──
function RefInput({ onSelect }: { onSelect: (s: Sugerencia) => void }) {
  const [query, setQuery]           = useState('')
  const [sugs, setSugs]             = useState<Sugerencia[]>([])
  const [abierto, setAbierto]       = useState(false)
  const [seleccionada, setSeleccionada] = useState('')
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  function buscar(q: string) {
    setQuery(q)
    setSeleccionada('')
    if (timer.current) clearTimeout(timer.current)
    if (q.length < 2) { setSugs([]); setAbierto(false); return }
    timer.current = setTimeout(async () => {
      const r = await fetch(`/api/referencias?q=${encodeURIComponent(q)}`)
      const data = await r.json()
      setSugs(data)
      setAbierto(data.length > 0)
    }, 250)
  }

  function elegir(s: Sugerencia) {
    setQuery(s.referencia)
    setSeleccionada(s.referencia)
    setSugs([])
    setAbierto(false)
    onSelect(s)
  }

  return (
    <div className="relative">
      <input
        name="referencia"
        value={query}
        onChange={e => buscar(e.target.value)}
        onBlur={() => setTimeout(() => setAbierto(false), 150)}
        placeholder="Buscar referencia..."
        autoComplete="off"
        required
        className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-amber-500"
      />
      {!seleccionada && query.length >= 2 && sugs.length === 0 && (
        <p className="text-xs text-red-400 mt-1">
          Referencia no encontrada en Maestro.{' '}
          <a href="/productos" className="underline hover:text-red-300">Crear referencia</a>
        </p>
      )}
      {abierto && (
        <div className="absolute z-50 w-full mt-1 bg-zinc-900 border border-zinc-700 rounded-lg shadow-xl overflow-hidden">
          {sugs.map(s => (
            <button key={s.referencia} type="button" onMouseDown={() => elegir(s)}
              className="w-full text-left px-3 py-2 hover:bg-zinc-800 transition-colors border-b border-zinc-700 last:border-0">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-amber-400 text-sm">{s.referencia}</span>
                <span className={`text-xs px-1.5 py-0.5 rounded ${s.cantidad_disponible > 0 ? 'bg-green-500/20 text-green-400' : 'bg-red-500/20 text-red-400'}`}>
                  {s.cantidad_disponible > 0 ? `${s.cantidad_disponible} disp.` : 'Sin stock'}
                </span>
              </div>
              <div className="text-zinc-300 text-xs">{s.descripcion}</div>
              {s.marca && <div className="text-zinc-500 text-xs">{s.marca}</div>}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export default function LineasPedidoTable({ lineas: lineasIniciales, pedidoId }: { lineas: Linea[], pedidoId: string }) {
  const [lineas, setLineas]         = useState<Linea[]>(lineasIniciales)
  const [editando, setEditando]     = useState<Linea | null>(null)
  const [eliminando, setEliminando] = useState<Linea | null>(null)
  const [agregando, setAgregando]   = useState(false)
  const [error, setError]           = useState('')
  const [loading, setLoading]       = useState(false)
  const [nuevaRef, setNuevaRef]     = useState<Sugerencia | null>(null)

  useEffect(() => { setLineas(lineasIniciales) }, [lineasIniciales])

  // Ordenar: con lineal primero (alfabético), sin lineal al final
  const ordenadas = [...lineas].sort((a, b) => {
    if (a.lineal && b.lineal) return a.lineal.localeCompare(b.lineal)
    if (a.lineal) return -1
    if (b.lineal) return 1
    return 0
  })

  const grupos: Record<string, Linea[]> = {}
  const sinLineal: Linea[] = []
  ordenadas.forEach(l => {
    if (l.lineal) {
      if (!grupos[l.lineal]) grupos[l.lineal] = []
      grupos[l.lineal].push(l)
    } else {
      sinLineal.push(l)
    }
  })
  const linealesOrdenados = Object.keys(grupos).sort()

  async function handleGuardar(formData: FormData) {
    setLoading(true); setError('')
    try {
      formData.set('referencia', editando!.referencia)
      await actualizarLineaPedido(formData)
      setEditando(null)
    } catch (e: any) { setError(e.message) }
    finally { setLoading(false) }
  }

  async function handleEliminar(formData: FormData) {
    setLoading(true); setError('')
    try {
      await eliminarLineaPedido(formData)
      setEliminando(null)
    } catch (e: any) { setError(e.message) }
    finally { setLoading(false) }
  }

  async function handleAgregar(formData: FormData) {
    setLoading(true); setError('')
    try {
      formData.set('pedido_id', pedidoId)
      await agregarLineaPedido(formData)
      setAgregando(false)
      setNuevaRef(null)
    } catch (e: any) { setError(e.message) }
    finally { setLoading(false) }
  }

  const FilaLinea = ({ l, i, lineal }: { l: Linea, i: number, lineal?: string }) => (
    <tr className="hover:bg-zinc-900/50">
      <td className="px-4 py-2">
        {lineal && i === 0 && (
          <span className="bg-amber-500/20 text-amber-400 border border-amber-500/30 px-2 py-0.5 rounded font-semibold text-xs">
            {lineal}
          </span>
        )}
        {!lineal && <span className="text-zinc-500">—</span>}
      </td>
      <td className="px-4 py-2">
        <Link href={`/productos/${encodeURIComponent(l.referencia)}`}
          className="font-mono text-amber-400 hover:text-amber-300 hover:underline underline-offset-2 transition-colors">
          {l.referencia}
        </Link>
      </td>
      <td className="px-4 py-2 text-zinc-300">{l.descripcion ?? '—'}</td>
      <td className="px-4 py-2 text-zinc-400">{l.marca ?? '—'}</td>
      <td className="px-4 py-2 text-zinc-400">{l.unidad_medida}</td>
      <td className="px-4 py-2 text-right text-white font-semibold">{Number(l.cantidad).toLocaleString()}</td>
      <td className="px-4 py-2 text-center">
        {l.estado_linea && l.estado_linea !== 'PENDIENTE' ? (
          <div className="flex flex-col items-center gap-0.5">
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${ESTADO_LINEA_CONFIG[l.estado_linea]?.color ?? 'bg-zinc-700 text-zinc-400'}`}>
              {ESTADO_LINEA_CONFIG[l.estado_linea]?.label ?? l.estado_linea}
            </span>
            {l.estado_linea === 'PARCIAL' && (
              <span className="text-[9px] text-zinc-500">
                {Number(l.cantidad_reservada ?? 0)} res. / {Number(l.cantidad_por_comprar ?? 0)} comprar
              </span>
            )}
            {l.estado_linea === 'PENDIENTE_COMPRA' && (
              <span className="text-[9px] text-red-400/70">
                {Number(l.cantidad)} sin stock
              </span>
            )}
            {l.estado_linea === 'RESERVADO' && (
              <span className="text-[9px] text-green-400/70">
                {Number(l.cantidad)} reservadas
              </span>
            )}
          </div>
        ) : (
          <span className="text-zinc-600 text-[10px]">—</span>
        )}
      </td>
      <td className="px-4 py-2 text-zinc-500">{l.observaciones ?? '—'}</td>
      <td className="px-4 py-2 text-zinc-500 text-xs">{fmtFecha(l.updated_at)}</td>
      <td className="px-4 py-2">
        <div className="flex gap-1 justify-end">
          <button onClick={() => { setEditando(l); setError('') }}
            className="text-zinc-500 hover:text-amber-400 px-1.5 py-0.5 rounded hover:bg-zinc-800 text-xs" title="Editar">✏️</button>
          <button onClick={() => { setEliminando(l); setError('') }}
            className="text-zinc-500 hover:text-red-400 px-1.5 py-0.5 rounded hover:bg-zinc-800 text-xs" title="Eliminar">🗑️</button>
        </div>
      </td>
    </tr>
  )

  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="text-zinc-500 uppercase border-b border-zinc-800">
              <th className="text-left px-4 py-2 w-16">Lineal</th>
              <th className="text-left px-4 py-2">Referencia</th>
              <th className="text-left px-4 py-2">Descripción</th>
              <th className="text-left px-4 py-2">Marca</th>
              <th className="text-left px-4 py-2 w-16">Unidad</th>
              <th className="text-right px-4 py-2 w-20">Cantidad</th>
              <th className="text-center px-4 py-2 w-28">Abast.</th>
              <th className="text-left px-4 py-2">Observaciones</th>
              <th className="text-left px-4 py-2 w-32">Últ. modificación</th>
              <th className="px-4 py-2 w-16"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800">
            {linealesOrdenados.map(lineal =>
              grupos[lineal].map((l, i) => <FilaLinea key={l.id} l={l} i={i} lineal={lineal} />)
            )}
            {sinLineal.map(l => <FilaLinea key={l.id} l={l} i={0} />)}
            {lineas.length === 0 && (
              <tr><td colSpan={10} className="px-4 py-8 text-center text-zinc-500">Sin referencias en este pedido</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Botón agregar línea */}
      <div className="p-3 border-t border-zinc-800">
        <button onClick={() => { setAgregando(true); setError(''); setNuevaRef(null) }}
          className="flex items-center gap-2 text-sm text-zinc-400 hover:text-amber-400 hover:bg-zinc-900 px-3 py-2 rounded-lg transition-colors w-full">
          <span className="text-lg leading-none">+</span> Agregar referencia
        </button>
      </div>

      {/* ── Modal agregar línea ── */}
      {agregando && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
          <div className="bg-zinc-950 border border-zinc-700 rounded-xl w-full max-w-lg shadow-2xl">
            <div className="flex items-center justify-between p-5 border-b border-zinc-800">
              <h2 className="text-white font-semibold">Agregar referencia</h2>
              <button onClick={() => { setAgregando(false); setNuevaRef(null) }} className="text-zinc-500 hover:text-white text-2xl leading-none">×</button>
            </div>
            <form action={handleAgregar} className="p-5 space-y-4">
              <input type="hidden" name="pedido_id" value={pedidoId} />

              <div>
                <label className="block text-xs text-zinc-400 mb-1">Referencia <span className="text-red-400">*</span></label>
                <RefInput onSelect={s => setNuevaRef(s)} />
              </div>

              {nuevaRef && (
                <div className="bg-zinc-900 rounded-lg px-3 py-2 text-xs space-y-0.5">
                  <p className="text-zinc-400">Descripción: <span className="text-white">{nuevaRef.descripcion || '—'}</span></p>
                  <p className="text-zinc-400">Marca: <span className="text-white">{nuevaRef.marca || '—'}</span></p>
                  <p className="text-zinc-400">Unidad: <span className="text-white">{nuevaRef.unidad_medida}</span></p>
                  <p className="text-zinc-400">Disponible: <span className={nuevaRef.cantidad_disponible > 0 ? 'text-green-400' : 'text-red-400'}>
                    {nuevaRef.cantidad_disponible}
                  </span></p>
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Lineal</label>
                  <input name="lineal" placeholder="Ej: L1"
                    className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-amber-500" />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Cantidad <span className="text-red-400">*</span></label>
                  <input name="cantidad" type="number" min="0.01" step="any" required
                    className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-amber-500" />
                </div>
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">Observaciones</label>
                <textarea name="observaciones" rows={2} placeholder="Observaciones adicionales..."
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-amber-500 resize-none" />
              </div>

              {error && <p className="text-red-400 text-sm bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">{error}</p>}

              <div className="flex gap-3 pt-1">
                <button type="button" onClick={() => { setAgregando(false); setNuevaRef(null) }}
                  className="flex-1 px-4 py-2 rounded-lg border border-zinc-700 text-zinc-400 hover:text-white hover:border-zinc-500 transition-colors text-sm">
                  Cancelar
                </button>
                <button type="submit" disabled={loading || !nuevaRef}
                  className="flex-1 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-semibold transition-colors text-sm disabled:opacity-40">
                  {loading ? 'Guardando...' : 'Agregar línea'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Modal editar ── */}
      {editando && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
          <div className="bg-zinc-950 border border-zinc-700 rounded-xl w-full max-w-lg shadow-2xl">
            <div className="flex items-center justify-between p-5 border-b border-zinc-800">
              <div>
                <h2 className="text-white font-semibold">Editar línea</h2>
                <p className="text-amber-400 font-mono text-sm mt-0.5">
                  {editando.referencia}{editando.descripcion ? ` — ${editando.descripcion}` : ''}
                </p>
              </div>
              <button onClick={() => setEditando(null)} className="text-zinc-500 hover:text-white text-2xl leading-none">×</button>
            </div>
            <form action={handleGuardar} className="p-5 space-y-4">
              <input type="hidden" name="id" value={editando.id} />
              <input type="hidden" name="pedido_id" value={editando.pedido_id} />
              <input type="hidden" name="referencia" value={editando.referencia} />

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Lineal</label>
                  <input name="lineal" defaultValue={editando.lineal ?? ''}
                    placeholder="Ej: L1"
                    className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-amber-500" />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Cantidad <span className="text-red-400">*</span></label>
                  <input name="cantidad" type="number" min="0.01" step="any" defaultValue={editando.cantidad} required
                    className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-amber-500" />
                </div>
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">Marca <span className="text-zinc-500 font-normal">(se actualiza desde Maestro al guardar)</span></label>
                <input name="marca" defaultValue={editando.marca ?? ''}
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-amber-500" />
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">Observaciones</label>
                <textarea name="observaciones" defaultValue={editando.observaciones ?? ''} rows={3}
                  placeholder="Observaciones adicionales..."
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-amber-500 resize-none" />
              </div>

              {error && <p className="text-red-400 text-sm bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">{error}</p>}

              <div className="flex gap-3 pt-1">
                <button type="button" onClick={() => setEditando(null)}
                  className="flex-1 px-4 py-2 rounded-lg border border-zinc-700 text-zinc-400 hover:text-white hover:border-zinc-500 transition-colors text-sm">
                  Cancelar
                </button>
                <button type="submit" disabled={loading}
                  className="flex-1 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-semibold transition-colors text-sm disabled:opacity-50">
                  {loading ? 'Guardando...' : 'Guardar cambios'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Modal eliminar ── */}
      {eliminando && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
          <div className="bg-zinc-950 border border-zinc-700 rounded-xl w-full max-w-sm shadow-2xl p-6 text-center space-y-4">
            <div className="text-4xl">⚠️</div>
            <h2 className="text-white font-semibold">¿Eliminar esta línea?</h2>
            <p className="text-amber-400 text-sm font-mono">{eliminando.referencia}</p>
            <p className="text-zinc-500 text-xs">Esta acción no se puede deshacer.</p>
            {error && <p className="text-red-400 text-sm">{error}</p>}
            <div className="flex gap-3">
              <button onClick={() => { setEliminando(null); setError('') }}
                className="flex-1 px-4 py-2 rounded-lg border border-zinc-700 text-zinc-400 hover:text-white transition-colors text-sm">
                Cancelar
              </button>
              <form action={handleEliminar} className="flex-1">
                <input type="hidden" name="id" value={eliminando.id} />
                <input type="hidden" name="pedido_id" value={eliminando.pedido_id} />
                <button type="submit" disabled={loading}
                  className="w-full px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white font-semibold transition-colors text-sm disabled:opacity-50">
                  {loading ? 'Eliminando...' : 'Sí, eliminar'}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
