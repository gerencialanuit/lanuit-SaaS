'use client'
import { useState, useRef, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { actualizarDescuentoCotizacion } from '@/app/actions'

type Props = {
  cotizacionId:   string
  descuentoInicial: number     // 0-100
  subtotalBruto:  number       // para mostrar preview en tiempo real
  editable?:      boolean      // false en estados cerrados (Aprobada, Rechazada, etc.)
}

const fmtCOP = (v: number) =>
  new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(v)

export default function DescuentoEditor({ cotizacionId, descuentoInicial, subtotalBruto, editable = true }: Props) {
  const router             = useRouter()
  const [editando,  setEditando]  = useState(false)
  const [pctInput,  setPctInput]  = useState(String(descuentoInicial || ''))
  const [saving,    setSaving]    = useState(false)
  const [error,     setError]     = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  // pct actual para visualización (puede venir de prop o del estado en edición)
  const pctActual   = Math.min(Math.max(Number(descuentoInicial) || 0, 0), 100)

  // Valores en tiempo real durante la edición
  const pctPreview      = Math.min(Math.max(parseFloat(pctInput) || 0, 0), 100)
  const descuentoValor  = subtotalBruto * (pctPreview / 100)
  const subtotalNeto    = subtotalBruto - descuentoValor

  // Valores guardados (para mostrar cuando no está editando)
  const descuentoGuardado = subtotalBruto * (pctActual / 100)
  const subtotalNetoGuardado = subtotalBruto - descuentoGuardado

  useEffect(() => {
    if (editando) inputRef.current?.focus()
  }, [editando])

  function abrirEditor() {
    if (!editable) return
    setPctInput(descuentoInicial > 0 ? String(descuentoInicial) : '')
    setError('')
    setEditando(true)
  }

  function cancelar() {
    setEditando(false)
    setError('')
  }

  async function guardar() {
    setSaving(true)
    setError('')
    try {
      await actualizarDescuentoCotizacion(cotizacionId, pctPreview)
      setEditando(false)
      router.refresh()
    } catch (e: any) {
      setError(e.message ?? 'Error al guardar')
    } finally {
      setSaving(false)
    }
  }

  // ── Modo edición ──────────────────────────────────────────────────────────
  if (editando) {
    return (
      <div className="flex items-center gap-2 bg-zinc-900 border border-amber-500/40 rounded-xl px-4 py-2">

        {/* Input % */}
        <div className="flex items-center gap-1.5">
          <span className="text-[10px] text-zinc-500 uppercase tracking-wider font-medium whitespace-nowrap">DTCO</span>
          <div className="relative flex items-center">
            <input
              ref={inputRef}
              type="number"
              min="0"
              max="100"
              step="0.5"
              value={pctInput}
              onChange={e => {
                const v = e.target.value
                if (v === '' || (Number(v) >= 0 && Number(v) <= 100)) setPctInput(v)
              }}
              onKeyDown={e => { if (e.key === 'Enter') guardar(); if (e.key === 'Escape') cancelar() }}
              placeholder="0"
              className="w-16 bg-zinc-800 border border-zinc-600 rounded-lg px-2 py-1 text-sm text-white text-right font-mono font-bold focus:outline-none focus:border-amber-500"
            />
            <span className="ml-1 text-zinc-400 text-sm font-semibold">%</span>
          </div>
        </div>

        {/* Preview en tiempo real */}
        {pctPreview > 0 && subtotalBruto > 0 && (
          <div className="flex items-center gap-2 border-l border-zinc-700 pl-2.5 ml-0.5">
            <div className="text-center">
              <p className="text-[9px] text-rose-400/80 uppercase tracking-wider">Descuento</p>
              <p className="text-xs font-bold text-rose-400 font-mono">-{fmtCOP(descuentoValor)}</p>
            </div>
            <div className="text-center">
              <p className="text-[9px] text-zinc-400 uppercase tracking-wider">Sub/DTCO</p>
              <p className="text-xs font-bold text-zinc-200 font-mono">{fmtCOP(subtotalNeto)}</p>
            </div>
          </div>
        )}

        {/* Botones */}
        <div className="flex items-center gap-1.5 border-l border-zinc-700 pl-2.5 ml-0.5">
          <button
            onClick={guardar}
            disabled={saving}
            className="px-3 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold transition-colors disabled:opacity-50 whitespace-nowrap">
            {saving ? '…' : '✓ Guardar'}
          </button>
          <button
            onClick={cancelar}
            disabled={saving}
            className="px-2 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-400 text-xs transition-colors">
            ✕
          </button>
        </div>

        {error && <p className="text-red-400 text-xs ml-1">⚠ {error}</p>}
      </div>
    )
  }

  // ── Modo visualización con descuento activo ───────────────────────────────
  if (pctActual > 0) {
    return (
      <>
        <button
          onClick={abrirEditor}
          title={editable ? 'Editar descuento' : undefined}
          className={`group bg-rose-500/10 border border-rose-500/30 rounded-lg px-4 py-1.5 text-center transition-colors
            ${editable ? 'hover:border-rose-500/60 hover:bg-rose-500/15 cursor-pointer' : 'cursor-default'}`}>
          <p className="text-[10px] text-rose-400/80 uppercase tracking-wider font-medium flex items-center justify-center gap-1">
            DTCO {pctActual}%
            {editable && <span className="opacity-0 group-hover:opacity-60 text-[9px]">✏</span>}
          </p>
          <p className="text-sm font-bold text-rose-400 font-mono">-{fmtCOP(descuentoGuardado)}</p>
        </button>
        <div className="bg-zinc-900 border border-zinc-600 rounded-lg px-4 py-1.5 text-center">
          <p className="text-[10px] text-zinc-400 uppercase tracking-wider font-medium">Subtotal/DTCO</p>
          <p className="text-sm font-bold text-zinc-200 font-mono">{fmtCOP(subtotalNetoGuardado)}</p>
        </div>
      </>
    )
  }

  // ── Sin descuento — botón para agregar ───────────────────────────────────
  if (!editable) return null

  return (
    <button
      onClick={abrirEditor}
      className="group flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-dashed border-zinc-700 hover:border-zinc-500 text-zinc-600 hover:text-zinc-400 text-xs transition-colors">
      <span className="text-[10px] font-medium">% DTCO</span>
      <span className="text-base leading-none group-hover:text-zinc-300 transition-colors">+</span>
    </button>
  )
}
