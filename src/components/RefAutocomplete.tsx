'use client'
/**
 * RefAutocomplete
 * Input de referencia con autocomplete via portal (evita overflow-hidden).
 * Al seleccionar una sugerencia llama onSelect con todos los campos del producto.
 */
import { useState, useRef, useEffect, useCallback } from 'react'
import { createPortal } from 'react-dom'

export type RefSuggestion = {
  referencia: string
  descripcion: string
  marca: string
  unidad_medida: string
  cantidad_disponible: number
  lead_time_dias: number
  costo_unitario: number | null
  tipo_abastecimiento: string | null
  moneda: string
}

type Props = {
  value: string
  noEncontrado: boolean
  searching: boolean
  onChange: (val: string) => void
  onSelect: (s: RefSuggestion) => void
  placeholder?: string
  className?: string
}

export default function RefAutocomplete({
  value, noEncontrado, searching, onChange, onSelect, placeholder = 'Buscar referencia…', className = '',
}: Props) {
  const [suggestions, setSuggestions] = useState<RefSuggestion[]>([])
  const [open, setOpen]               = useState(false)
  const [coords, setCoords]           = useState({ top: 0, left: 0, width: 0 })
  const inputRef  = useRef<HTMLInputElement>(null)
  const menuRef   = useRef<HTMLDivElement>(null)
  const debounce  = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  // Recalcular posición del input para el portal
  function recalcCoords() {
    if (!inputRef.current) return
    const r = inputRef.current.getBoundingClientRect()
    setCoords({ top: r.bottom + window.scrollY + 4, left: r.left + window.scrollX, width: Math.max(r.width, 320) })
  }

  // Buscar con debounce
  const buscar = useCallback((q: string) => {
    clearTimeout(debounce.current)
    if (q.length < 2) { setSuggestions([]); setOpen(false); return }
    debounce.current = setTimeout(async () => {
      try {
        const data: RefSuggestion[] = await fetch(`/api/referencias?q=${encodeURIComponent(q)}`).then(r => r.json())
        setSuggestions(data)
        setOpen(data.length > 0)
        recalcCoords()
      } catch { setSuggestions([]); setOpen(false) }
    }, 280)
  }, [])

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    onChange(e.target.value)
    buscar(e.target.value)
  }

  function handleSelect(s: RefSuggestion) {
    onSelect(s)
    setSuggestions([])
    setOpen(false)
  }

  // Cerrar al clic fuera
  useEffect(() => {
    function handler(e: MouseEvent) {
      const t = e.target as Node
      if (!inputRef.current?.contains(t) && !menuRef.current?.contains(t)) setOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  // Reposicionar en scroll/resize
  useEffect(() => {
    if (!open) return
    const handler = () => recalcCoords()
    window.addEventListener('scroll', handler, true)
    window.addEventListener('resize', handler)
    return () => { window.removeEventListener('scroll', handler, true); window.removeEventListener('resize', handler) }
  }, [open])

  const portal = open && typeof document !== 'undefined'
    ? createPortal(
        <div ref={menuRef}
          style={{ position: 'absolute', top: coords.top, left: coords.left, width: coords.width, zIndex: 9999 }}
          className="bg-zinc-900 border border-zinc-700 rounded-xl shadow-2xl overflow-hidden">
          {suggestions.map(s => (
            <button key={s.referencia} type="button"
              onMouseDown={e => { e.preventDefault(); handleSelect(s) }}
              className="w-full text-left px-3 py-2.5 hover:bg-zinc-800 transition-colors border-b border-zinc-700/40 last:border-0">
              <div className="flex items-center justify-between gap-2 mb-0.5">
                <span className="font-mono text-amber-400 text-xs font-semibold">{s.referencia}</span>
                <span className={`text-xs font-semibold px-1.5 py-0.5 rounded ${
                  s.cantidad_disponible > 0 ? 'bg-green-500/20 text-green-400' : 'bg-red-500/20 text-red-400'
                }`}>
                  Stock: {s.cantidad_disponible}
                </span>
              </div>
              {s.descripcion && <div className="text-zinc-400 text-xs truncate">{s.descripcion}</div>}
              {(s.marca || s.unidad_medida) && (
                <div className="text-zinc-600 text-xs mt-0.5">
                  {s.marca && <span className="mr-2">{s.marca}</span>}
                  {s.unidad_medida && <span>{s.unidad_medida}</span>}
                </div>
              )}
            </button>
          ))}
        </div>,
        document.body
      )
    : null

  return (
    <div className="relative">
      <input
        ref={inputRef}
        value={value}
        onChange={handleChange}
        onFocus={() => { if (suggestions.length > 0) { recalcCoords(); setOpen(true) } }}
        placeholder={placeholder}
        autoComplete="off"
        className={`w-full bg-zinc-900 border rounded px-2 py-1.5 text-xs text-white placeholder-zinc-600 focus:outline-none ${
          noEncontrado ? 'border-red-500 focus:border-red-400' : 'border-zinc-700 focus:border-amber-500'
        } ${className}`}
      />
      {searching && (
        <span className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-500 text-xs animate-pulse">…</span>
      )}
      {portal}
    </div>
  )
}
