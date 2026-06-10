'use client'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import RefAutocomplete from '@/components/RefAutocomplete'
import type { RefSuggestion } from '@/components/RefAutocomplete'

type Props = {
  defaultRef:   string
  defaultDesde: string
  defaultHasta: string
  defaultTipo:  string
  tiposUnicos:  string[]
}

const TIPOS_ESTANDAR = ['ENTRADA', 'SALIDA', 'TRASLADO', 'RECEPCION', 'AJUSTE_POSITIVO', 'AJUSTE_NEGATIVO', 'IMPORTACION']

export default function KardexFiltros({
  defaultRef, defaultDesde, defaultHasta, defaultTipo, tiposUnicos,
}: Props) {
  const router              = useRouter()
  const [, startTransition] = useTransition()

  const [ref,   setRef]   = useState(defaultRef)
  const [desde, setDesde] = useState(defaultDesde)
  const [hasta, setHasta] = useState(defaultHasta)
  const [tipo,  setTipo]  = useState(defaultTipo)

  // Construir URL con los filtros actuales
  function buildUrl(refValue: string, desdeValue: string, hastaValue: string, tipoValue: string) {
    const p = new URLSearchParams()
    if (refValue)   p.set('ref',   refValue.toUpperCase())
    if (desdeValue) p.set('desde', desdeValue)
    if (hastaValue) p.set('hasta', hastaValue)
    if (tipoValue)  p.set('tipo',  tipoValue)
    return `/inventario/kardex${p.size > 0 ? `?${p.toString()}` : ''}`
  }

  // Al seleccionar del dropdown → navegar inmediatamente
  function handleSelect(s: RefSuggestion) {
    setRef(s.referencia)
    startTransition(() => {
      router.push(buildUrl(s.referencia, desde, hasta, tipo))
    })
  }

  // Submit manual (botón Consultar o Enter)
  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    startTransition(() => {
      router.push(buildUrl(ref, desde, hasta, tipo))
    })
  }

  // Limpiar todo
  function handleLimpiar() {
    setRef(''); setDesde(''); setHasta(''); setTipo('')
    startTransition(() => router.push('/inventario/kardex'))
  }

  const hayFiltros = !!(ref || desde || hasta || tipo)

  // Combinar tipos únicos del producto con los estándar
  const opcionesTipo = [...new Set([...TIPOS_ESTANDAR, ...tiposUnicos])].sort()

  return (
    <form onSubmit={handleSubmit} className="bg-zinc-950 border border-zinc-800 rounded-xl p-4">
      <div className="grid grid-cols-4 gap-3 items-end">

        {/* Referencia con autocomplete */}
        <div className="col-span-1">
          <label className="text-[10px] text-zinc-400 uppercase tracking-widest block mb-1">
            Referencia *
          </label>
          <RefAutocomplete
            value={ref}
            noEncontrado={false}
            searching={false}
            placeholder="Buscar referencia…"
            onChange={val => setRef(val.toUpperCase())}
            onSelect={handleSelect}
            className="!text-sm !px-3 !py-2 !rounded-lg font-mono uppercase"
          />
        </div>

        {/* Desde */}
        <div>
          <label className="text-[10px] text-zinc-400 uppercase tracking-widest block mb-1">Desde</label>
          <input
            type="date"
            value={desde}
            onChange={e => setDesde(e.target.value)}
            className="w-full px-3 py-2 bg-zinc-900 border border-zinc-700 rounded-lg text-sm text-white focus:outline-none focus:border-amber-500/50"
          />
        </div>

        {/* Hasta */}
        <div>
          <label className="text-[10px] text-zinc-400 uppercase tracking-widest block mb-1">Hasta</label>
          <input
            type="date"
            value={hasta}
            onChange={e => setHasta(e.target.value)}
            className="w-full px-3 py-2 bg-zinc-900 border border-zinc-700 rounded-lg text-sm text-white focus:outline-none focus:border-amber-500/50"
          />
        </div>

        {/* Tipo + Botones */}
        <div className="flex gap-2">
          <div className="flex-1">
            <label className="text-[10px] text-zinc-400 uppercase tracking-widest block mb-1">Tipo</label>
            <select
              value={tipo}
              onChange={e => setTipo(e.target.value)}
              className="w-full px-3 py-2 bg-zinc-900 border border-zinc-700 rounded-lg text-sm text-white focus:outline-none focus:border-amber-500/50"
            >
              <option value="">Todos</option>
              {opcionesTipo.map(t => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>
          <div className="flex items-end gap-1.5">
            <button
              type="submit"
              className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-black text-sm font-bold rounded-lg transition-colors whitespace-nowrap"
            >
              Consultar
            </button>
            {hayFiltros && (
              <button
                type="button"
                onClick={handleLimpiar}
                className="px-3 py-2 text-xs text-zinc-400 hover:text-zinc-300 border border-zinc-700 rounded-lg transition-colors"
                title="Limpiar filtros"
              >
                ✕
              </button>
            )}
          </div>
        </div>
      </div>
    </form>
  )
}
