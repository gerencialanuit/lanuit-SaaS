'use client'
import { useState } from 'react'

export type LineaOCModal = {
  id: string
  referencia: string
  descripcion?: string | null
  cantidad_solicitada: number
  cantidad_recibida: number
}

type Props = {
  linea: LineaOCModal
  onClose: () => void
  onConfirm: (cantidadRecibida: number, estadoLinea: string) => Promise<void>
  isLoading?: boolean
}

const fmtCOP = (v: number) =>
  new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(v)

export default function RegistroRecepcionModal({ linea, onClose, onConfirm, isLoading = false }: Props) {
  const [cantidadRecibida, setCantidadRecibida] = useState(linea.cantidad_recibida)
  const [estadoLinea, setEstadoLinea] = useState<'Pendiente' | 'Parcial' | 'Completada'>(() => {
    if (linea.cantidad_recibida >= linea.cantidad_solicitada) return 'Completada'
    if (linea.cantidad_recibida > 0) return 'Parcial'
    return 'Pendiente'
  })
  const [error, setError] = useState('')

  const falta = linea.cantidad_solicitada - cantidadRecibida
  const pct = (cantidadRecibida / linea.cantidad_solicitada) * 100

  // Determinar estado sugerido basado en cantidad
  const actualizarEstadoSugerido = (cant: number) => {
    if (cant >= linea.cantidad_solicitada) setEstadoLinea('Completada')
    else if (cant > 0) setEstadoLinea('Parcial')
    else setEstadoLinea('Pendiente')
  }

  const handleConfirm = async () => {
    setError('')

    if (cantidadRecibida < 0) {
      setError('Cantidad no puede ser negativa')
      return
    }

    if (cantidadRecibida > linea.cantidad_solicitada) {
      setError(`No puede recibir más de ${linea.cantidad_solicitada.toLocaleString()} unidades`)
      return
    }

    try {
      await onConfirm(cantidadRecibida, estadoLinea)
      onClose()
    } catch (err: any) {
      setError(err.message ?? 'Error al registrar recepción')
    }
  }

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
      <div className="bg-zinc-950 border border-zinc-800 rounded-xl shadow-2xl w-full max-w-md">
        {/* Encabezado */}
        <div className="px-6 py-4 border-b border-zinc-800 bg-zinc-900/50">
          <h2 className="text-lg font-bold text-white">Registrar Recepción</h2>
          <p className="text-xs text-zinc-500 mt-1">
            Referencia: <span className="font-mono text-amber-400">{linea.referencia}</span>
          </p>
        </div>

        {/* Contenido */}
        <div className="px-6 py-5 space-y-4">

          {/* Descripción */}
          {linea.descripcion && (
            <div>
              <p className="text-xs text-zinc-500 uppercase tracking-wider mb-1">Descripción</p>
              <p className="text-sm text-zinc-300">{linea.descripcion}</p>
            </div>
          )}

          {/* Resumen cantidades */}
          <div className="grid grid-cols-3 gap-3 bg-zinc-900/50 rounded-lg p-3">
            <div className="text-center">
              <p className="text-[10px] text-zinc-500 uppercase">Solicitada</p>
              <p className="text-lg font-bold text-white">{linea.cantidad_solicitada.toLocaleString()}</p>
            </div>
            <div className="text-center">
              <p className="text-[10px] text-zinc-500 uppercase">Recibida</p>
              <p className="text-lg font-bold text-amber-400">{cantidadRecibida.toLocaleString()}</p>
            </div>
            <div className="text-center">
              <p className="text-[10px] text-zinc-500 uppercase">Falta</p>
              <p className={`text-lg font-bold ${falta > 0 ? 'text-red-400' : 'text-green-400'}`}>
                {falta.toLocaleString()}
              </p>
            </div>
          </div>

          {/* Barra de progreso */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs text-zinc-500 uppercase tracking-wider">Progreso</p>
              <p className={`text-sm font-bold ${pct >= 100 ? 'text-green-400' : pct >= 50 ? 'text-amber-400' : 'text-red-400'}`}>
                {pct.toFixed(0)}%
              </p>
            </div>
            <div className="w-full bg-zinc-800 rounded-full h-2 overflow-hidden">
              <div
                className={`h-full transition-all ${
                  pct >= 100 ? 'bg-green-500' : pct >= 50 ? 'bg-amber-500' : 'bg-red-500'
                }`}
                style={{ width: `${Math.min(pct, 100)}%` }}
              />
            </div>
          </div>

          {/* Input cantidad recibida */}
          <div>
            <label className="block text-xs text-zinc-500 uppercase tracking-wider mb-2">
              Cantidad a registrar
            </label>
            <input
              type="number"
              min={0}
              max={linea.cantidad_solicitada}
              step={1}
              value={cantidadRecibida}
              onChange={e => {
                const v = parseFloat(e.target.value) || 0
                setCantidadRecibida(v)
                actualizarEstadoSugerido(v)
              }}
              disabled={isLoading}
              className="w-full bg-zinc-800 border border-zinc-600 rounded-lg px-4 py-3 text-white text-right font-mono font-bold focus:outline-none focus:border-amber-500 disabled:opacity-50 disabled:cursor-not-allowed"
            />
          </div>

          {/* Selector estado línea */}
          <div>
            <label className="block text-xs text-zinc-500 uppercase tracking-wider mb-2">
              Estado de la línea
            </label>
            <div className="flex gap-2">
              {(['Pendiente', 'Parcial', 'Completada'] as const).map(estado => (
                <button
                  key={estado}
                  onClick={() => setEstadoLinea(estado)}
                  disabled={isLoading}
                  className={`flex-1 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                    estadoLinea === estado
                      ? 'bg-amber-500 text-black'
                      : 'bg-zinc-800 text-zinc-400 hover:text-white'
                  } disabled:opacity-50 disabled:cursor-not-allowed`}
                >
                  {estado}
                </button>
              ))}
            </div>
          </div>

          {/* Error */}
          {error && (
            <div className="bg-red-500/15 border border-red-500/30 rounded-lg px-3 py-2">
              <p className="text-xs text-red-400">✗ {error}</p>
            </div>
          )}

        </div>

        {/* Botones */}
        <div className="px-6 py-4 border-t border-zinc-800 flex gap-3 justify-end">
          <button
            onClick={onClose}
            disabled={isLoading}
            className="px-4 py-2 rounded-lg text-sm font-medium bg-zinc-800 text-zinc-300 hover:bg-zinc-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Cancelar
          </button>
          <button
            onClick={handleConfirm}
            disabled={isLoading}
            className="px-4 py-2 rounded-lg text-sm font-semibold bg-green-600 text-white hover:bg-green-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
          >
            {isLoading && (
              <svg className="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
              </svg>
            )}
            {isLoading ? 'Registrando…' : 'Confirmar'}
          </button>
        </div>
      </div>
    </div>
  )
}
