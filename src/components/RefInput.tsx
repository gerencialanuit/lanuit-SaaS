'use client'
/**
 * RefInput — input con autocompletado de referencias del maestro de productos.
 * Reutilizable en FacturaForm, BodegaMovimientoForm, ConsignacionForm, etc.
 *
 * Al seleccionar una referencia llama a onSelect() con los datos del producto.
 */
import { useState, useRef, useEffect } from 'react'

export type ProductoSug = {
  referencia:          string
  descripcion:         string
  marca:               string
  unidad_medida:       string
  cantidad_disponible: number
  lead_time_dias:      number
  costo_unitario:      number | null
  tipo_abastecimiento: string | null
  moneda:              string
}

type Props = {
  value?:       string                          // valor controlado (opcional)
  placeholder?: string
  className?:   string
  disabled?:    boolean
  autoFocus?:   boolean
  onSelect:     (p: ProductoSug) => void        // callback al elegir
  onChange?:    (raw: string) => void           // callback al escribir sin elegir
  /** Si true, permite valores libres (no obliga a seleccionar del maestro) */
  allowFree?:   boolean
  /** Mostrar badge de stock en el dropdown */
  showStock?:   boolean
}

export default function RefInput({
  value,
  placeholder = 'Buscar referencia…',
  className = '',
  disabled = false,
  autoFocus = false,
  onSelect,
  onChange,
  allowFree = false,
  showStock = true,
}: Props) {
  const [query, setQuery]     = useState(value ?? '')
  const [sugs,  setSugs]      = useState<ProductoSug[]>([])
  const [open,  setOpen]      = useState(false)
  const [loading, setLoading] = useState(false)
  const [matched, setMatched] = useState(false)   // se eligió del dropdown
  const timer  = useRef<ReturnType<typeof setTimeout> | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  // Sincronizar valor controlado
  useEffect(() => {
    if (value !== undefined && value !== query) {
      setQuery(value)
      setMatched(!!value)
    }
  }, [value])

  function buscar(q: string) {
    setQuery(q)
    setMatched(false)
    onChange?.(q)
    if (timer.current) clearTimeout(timer.current)
    if (q.length < 2) { setSugs([]); setOpen(false); return }
    setLoading(true)
    timer.current = setTimeout(async () => {
      try {
        const data: ProductoSug[] = await fetch(
          `/api/referencias?q=${encodeURIComponent(q)}`
        ).then(r => r.json())
        setSugs(data)
        setOpen(data.length > 0)
      } catch {
        setSugs([])
        setOpen(false)
      } finally {
        setLoading(false)
      }
    }, 220)
  }

  function elegir(p: ProductoSug) {
    setQuery(p.referencia)
    setMatched(true)
    setSugs([])
    setOpen(false)
    onSelect(p)
  }

  function handleBlur() {
    // Cierra el dropdown con un pequeño delay para que el click en opción se registre
    setTimeout(() => setOpen(false), 160)
  }

  const noEncontrado = !loading && !matched && query.length >= 2 && sugs.length === 0

  return (
    <div className="relative">
      <input
        ref={inputRef}
        type="text"
        value={query}
        onChange={e => buscar(e.target.value)}
        onBlur={handleBlur}
        onFocus={() => query.length >= 2 && sugs.length > 0 && setOpen(true)}
        placeholder={placeholder}
        disabled={disabled}
        autoFocus={autoFocus}
        autoComplete="off"
        spellCheck={false}
        className={`w-full bg-zinc-800 border rounded px-2 py-1.5 text-white text-sm
          focus:outline-none focus:border-amber-500 transition-colors
          ${matched ? 'border-emerald-600' : noEncontrado && !allowFree ? 'border-red-600' : 'border-zinc-700'}
          ${disabled ? 'opacity-40 cursor-not-allowed' : ''}
          ${className}`}
      />

      {/* Indicador de carga */}
      {loading && (
        <div className="absolute right-2 top-1/2 -translate-y-1/2">
          <div className="w-3.5 h-3.5 border-2 border-zinc-600 border-t-amber-500 rounded-full animate-spin" />
        </div>
      )}

      {/* Aviso no encontrado */}
      {noEncontrado && !allowFree && (
        <p className="text-[10px] text-red-400 mt-0.5">
          No existe en Maestro.{' '}
          <a href="/productos" target="_blank" className="underline hover:text-red-300">Crear →</a>
        </p>
      )}

      {/* Dropdown */}
      {open && sugs.length > 0 && (
        <div className="absolute z-[9999] w-full mt-1 bg-zinc-900 border border-zinc-700 rounded-xl shadow-2xl overflow-hidden max-h-64 overflow-y-auto">
          {sugs.map(s => (
            <button
              key={s.referencia}
              type="button"
              onMouseDown={() => elegir(s)}
              className="w-full text-left px-3 py-2.5 hover:bg-zinc-800 border-b border-zinc-800 last:border-0 transition-colors"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-amber-400 text-sm font-semibold">
                  {s.referencia}
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  {s.marca && (
                    <span className="text-[10px] text-zinc-500">{s.marca}</span>
                  )}
                  {showStock && (
                    <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${
                      s.cantidad_disponible > 0
                        ? 'bg-emerald-500/20 text-emerald-400'
                        : 'bg-red-500/20 text-red-400'
                    }`}>
                      {s.cantidad_disponible > 0
                        ? `${s.cantidad_disponible} ${s.unidad_medida}`
                        : 'Sin stock'}
                    </span>
                  )}
                </div>
              </div>
              <p className="text-zinc-300 text-xs mt-0.5 truncate">{s.descripcion}</p>
              {s.costo_unitario != null && (
                <p className="text-zinc-600 text-[10px] mt-0.5">
                  Costo: {new Intl.NumberFormat('es-CO', {
                    style: 'currency', currency: 'COP', maximumFractionDigits: 0
                  }).format(s.costo_unitario)} {s.moneda !== 'COP' ? `(${s.moneda})` : ''}
                </p>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
