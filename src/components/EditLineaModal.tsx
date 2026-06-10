'use client'

import { useState } from 'react'
import { actualizarLineaPedido, eliminarLineaPedido } from '@/app/actions'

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
}

export default function EditLineaModal({ lineas }: { lineas: Linea[] }) {
  const [editando, setEditando] = useState<Linea | null>(null)
  const [eliminando, setEliminando] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleGuardar(formData: FormData) {
    setLoading(true)
    setError('')
    try {
      await actualizarLineaPedido(formData)
      setEditando(null)
    } catch (e: any) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  async function handleEliminar(formData: FormData) {
    setLoading(true)
    setError('')
    try {
      await eliminarLineaPedido(formData)
      setEliminando(null)
    } catch (e: any) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      {/* ── Botones editar en cada fila ── */}
      {lineas.map(l => (
        <div key={l.id} id={`edit-btn-${l.id}`} className="inline-flex gap-1">
          <button
            onClick={() => { setEditando(l); setError('') }}
            className="text-xs text-zinc-500 hover:text-amber-400 transition-colors px-1.5 py-0.5 rounded hover:bg-zinc-800"
            title="Editar línea"
          >
            ✏️
          </button>
          <button
            onClick={() => setEliminando(l.id)}
            className="text-xs text-zinc-500 hover:text-red-400 transition-colors px-1.5 py-0.5 rounded hover:bg-zinc-800"
            title="Eliminar línea"
          >
            🗑️
          </button>
        </div>
      ))}

      {/* ── Modal editar ── */}
      {editando && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
          <div className="bg-zinc-950 border border-zinc-700 rounded-xl w-full max-w-lg shadow-2xl">
            <div className="flex items-center justify-between p-5 border-b border-zinc-800">
              <div>
                <h2 className="text-white font-semibold">Editar línea</h2>
                <p className="text-amber-400 font-mono text-sm mt-0.5">{editando.referencia} — {editando.descripcion}</p>
              </div>
              <button onClick={() => setEditando(null)} className="text-zinc-500 hover:text-white text-xl leading-none">×</button>
            </div>

            <form action={handleGuardar} className="p-5 space-y-4">
              <input type="hidden" name="id" value={editando.id} />
              <input type="hidden" name="pedido_id" value={editando.pedido_id} />

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Lineal</label>
                  <input
                    name="lineal"
                    defaultValue={editando.lineal ?? ''}
                    placeholder="Ej: L1"
                    className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Cantidad <span className="text-red-400">*</span></label>
                  <input
                    name="cantidad"
                    type="number"
                    min="0.01"
                    step="any"
                    defaultValue={editando.cantidad}
                    required
                    className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">Marca</label>
                <input
                  name="marca"
                  defaultValue={editando.marca ?? ''}
                  placeholder="Ej: VIBIA"
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">Observaciones</label>
                <textarea
                  name="observaciones"
                  defaultValue={editando.observaciones ?? ''}
                  rows={3}
                  placeholder="Observaciones adicionales..."
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-amber-500 resize-none"
                />
              </div>

              {error && <p className="text-red-400 text-sm bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">{error}</p>}

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setEditando(null)}
                  className="flex-1 px-4 py-2 rounded-lg border border-zinc-700 text-zinc-400 hover:text-white hover:border-zinc-500 transition-colors text-sm"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-semibold transition-colors text-sm disabled:opacity-50"
                >
                  {loading ? 'Guardando...' : 'Guardar cambios'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Modal confirmar eliminación ── */}
      {eliminando && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
          <div className="bg-zinc-950 border border-zinc-700 rounded-xl w-full max-w-sm shadow-2xl p-6 text-center space-y-4">
            <div className="text-4xl">⚠️</div>
            <h2 className="text-white font-semibold">¿Eliminar esta línea?</h2>
            <p className="text-zinc-400 text-sm">Esta acción no se puede deshacer.</p>
            {error && <p className="text-red-400 text-sm">{error}</p>}
            <div className="flex gap-3">
              <button
                onClick={() => { setEliminando(null); setError('') }}
                className="flex-1 px-4 py-2 rounded-lg border border-zinc-700 text-zinc-400 hover:text-white transition-colors text-sm"
              >
                Cancelar
              </button>
              <form action={handleEliminar} className="flex-1">
                <input type="hidden" name="id" value={eliminando} />
                <input type="hidden" name="pedido_id" value={lineas[0]?.pedido_id ?? ''} />
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white font-semibold transition-colors text-sm disabled:opacity-50"
                >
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
