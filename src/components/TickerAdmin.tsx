'use client'
import { useState, useEffect, useTransition, useRef } from 'react'
import { agregarTickerMensaje, eliminarTickerMensaje, actualizarTickerMensaje } from '@/app/actions'

interface Mensaje { id: string; mensaje: string; orden: number }

export default function TickerAdmin() {
  const [mensajes,   setMensajes]   = useState<Mensaje[]>([])
  const [texto,      setTexto]      = useState('')
  const [open,       setOpen]       = useState(false)
  const [editandoId, setEditandoId] = useState<string | null>(null)
  const [editTexto,  setEditTexto]  = useState('')
  const [isPending,  startTransition] = useTransition()
  const [error,      setError]      = useState('')
  const editRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    fetch('/api/ticker-mensajes')
      .then(r => r.json())
      .then(setMensajes)
      .catch(() => {})
  }, [])

  // Focus al abrir edición
  useEffect(() => {
    if (editandoId && editRef.current) editRef.current.focus()
  }, [editandoId])

  function handleAgregar() {
    if (!texto.trim()) return
    setError('')
    startTransition(async () => {
      try {
        const nuevo = await agregarTickerMensaje(texto.trim())
        setMensajes(prev => [...prev, nuevo])
        setTexto('')
      } catch (e: any) { setError(e.message ?? 'Error al guardar') }
    })
  }

  function handleEliminar(id: string) {
    startTransition(async () => {
      try {
        await eliminarTickerMensaje(id)
        setMensajes(prev => prev.filter(m => m.id !== id))
        if (editandoId === id) setEditandoId(null)
      } catch (e: any) { setError(e.message ?? 'Error al eliminar') }
    })
  }

  function abrirEdicion(m: Mensaje) {
    setEditandoId(m.id)
    setEditTexto(m.mensaje)
  }

  function cancelarEdicion() {
    setEditandoId(null)
    setEditTexto('')
  }

  function handleGuardarEdicion() {
    if (!editTexto.trim() || !editandoId) return
    setError('')
    startTransition(async () => {
      try {
        await actualizarTickerMensaje(editandoId, editTexto.trim())
        setMensajes(prev => prev.map(m =>
          m.id === editandoId ? { ...m, mensaje: editTexto.trim() } : m
        ))
        cancelarEdicion()
      } catch (e: any) { setError(e.message ?? 'Error al guardar') }
    })
  }

  return (
    <div className="border-t border-zinc-900">

      {/* Header colapsable */}
      <button
        onClick={() => setOpen(p => !p)}
        title="Avisos ticker"
        className="w-full flex items-center justify-center group-hover/sidebar:justify-between px-2 group-hover/sidebar:px-3 py-2.5 hover:bg-zinc-900/60 transition-colors"
      >
        <span className="text-base leading-none shrink-0">📢</span>
        <div className="overflow-hidden whitespace-nowrap w-0 group-hover/sidebar:w-auto opacity-0 group-hover/sidebar:opacity-100 transition-all duration-300 flex items-center gap-2 flex-1 ml-0 group-hover/sidebar:ml-2.5">
          <span className="text-sm text-zinc-400 font-medium">Avisos</span>
          {mensajes.length > 0 && (
            <span className="text-[10px] bg-amber-500/20 text-amber-400 border border-amber-500/30 px-1.5 py-0.5 rounded-full font-bold">
              {mensajes.length}
            </span>
          )}
          <span className="ml-auto text-zinc-700 text-xs">{open ? '▲' : '▼'}</span>
        </div>
      </button>

      {/* Panel */}
      {open && (
        <div className="overflow-hidden w-0 group-hover/sidebar:w-auto opacity-0 group-hover/sidebar:opacity-100 transition-all duration-300">
          <div className="px-3 pb-3 space-y-2">

            {error && <p className="text-[10px] text-red-400">⚠ {error}</p>}

            {/* Lista de mensajes */}
            {mensajes.length === 0 && !editandoId && (
              <p className="text-[11px] text-zinc-600 italic px-1">Sin avisos activos.</p>
            )}

            <div className="space-y-1 max-h-48 overflow-y-auto pr-0.5">
              {mensajes.map((m, i) => (
                <div key={m.id}>
                  {/* Modo edición de este mensaje */}
                  {editandoId === m.id ? (
                    <div className="bg-zinc-900 border border-amber-500/40 rounded-md p-2 space-y-2">
                      <textarea
                        ref={editRef}
                        value={editTexto}
                        onChange={e => setEditTexto(e.target.value)}
                        onKeyDown={e => {
                          if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleGuardarEdicion() }
                          if (e.key === 'Escape') cancelarEdicion()
                        }}
                        rows={3}
                        className="w-full bg-zinc-950 border border-zinc-700 focus:border-amber-500/60 rounded px-2 py-1.5 text-[11px] text-zinc-200 resize-none outline-none transition-colors"
                      />
                      <div className="flex gap-1.5">
                        <button
                          onClick={handleGuardarEdicion}
                          disabled={isPending || !editTexto.trim()}
                          className="flex-1 py-1 bg-amber-500/20 hover:bg-amber-500/30 disabled:opacity-30 border border-amber-500/40 text-amber-400 text-[10px] font-bold rounded transition-colors"
                        >
                          {isPending ? '…' : 'Guardar'}
                        </button>
                        <button
                          onClick={cancelarEdicion}
                          className="flex-1 py-1 bg-zinc-800 hover:bg-zinc-700 text-zinc-400 text-[10px] rounded transition-colors"
                        >
                          Cancelar
                        </button>
                        <button
                          onClick={() => handleEliminar(m.id)}
                          disabled={isPending}
                          className="px-2 py-1 bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-red-400 text-[10px] rounded transition-colors disabled:opacity-30"
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                  ) : (
                    /* Modo lectura */
                    <div
                      onClick={() => abrirEdicion(m)}
                      className="flex items-start gap-1.5 bg-zinc-900 border border-zinc-800 hover:border-amber-500/30 hover:bg-zinc-800/60 rounded-md px-2 py-1.5 cursor-pointer group/item transition-colors"
                    >
                      <span className="text-amber-500 text-[10px] font-bold mt-0.5 shrink-0">{i + 1}</span>
                      <span className="text-[11px] text-zinc-400 group-hover/item:text-zinc-200 flex-1 leading-snug line-clamp-2 transition-colors">{m.mensaje}</span>
                      <span className="shrink-0 text-zinc-700 group-hover/item:text-amber-500/60 text-[10px] mt-0.5 transition-colors">✎</span>
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Input nuevo aviso — oculto mientras se edita */}
            {!editandoId && (
              <>
                <textarea
                  value={texto}
                  onChange={e => setTexto(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleAgregar() } }}
                  placeholder="Nuevo aviso… (Enter)"
                  rows={2}
                  className="w-full bg-zinc-900 border border-zinc-800 focus:border-amber-500/60 rounded-md px-2 py-1.5 text-[11px] text-zinc-300 placeholder-zinc-700 resize-none outline-none transition-colors"
                />
                <button
                  onClick={handleAgregar}
                  disabled={isPending || !texto.trim()}
                  className="w-full py-1.5 bg-amber-500/10 hover:bg-amber-500/20 disabled:opacity-30 border border-amber-500/30 text-amber-400 text-[11px] font-bold rounded-md transition-colors"
                >
                  {isPending ? 'Guardando…' : '+ Agregar aviso'}
                </button>
              </>
            )}

          </div>
        </div>
      )}
    </div>
  )
}
