'use client'
import { useEffect } from 'react'
import Link from 'next/link'

export default function ErrorDetalleCRM({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error('[CRM Detalle] Error:', error)
  }, [error])

  return (
    <div className="min-h-[60vh] flex items-center justify-center">
      <div className="bg-red-950/40 border border-red-800 rounded-xl p-8 max-w-lg w-full space-y-4">
        <div className="flex items-center gap-3">
          <span className="text-2xl">⚠️</span>
          <h2 className="text-lg font-bold text-red-400">Error al cargar detalle CRM</h2>
        </div>
        <p className="text-sm text-red-300 font-mono bg-red-950/60 rounded-lg p-3 break-all">
          {error.message || 'Error desconocido'}
        </p>
        {error.digest && (
          <p className="text-xs text-red-700">Digest: {error.digest}</p>
        )}
        <div className="flex gap-3 pt-2">
          <button
            onClick={reset}
            className="px-4 py-2 rounded-lg bg-red-800 hover:bg-red-700 text-white text-sm transition-colors"
          >
            Reintentar
          </button>
          <Link
            href="/ventas/proyectos"
            className="px-4 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-sm transition-colors"
          >
            ← Volver al CRM
          </Link>
        </div>
      </div>
    </div>
  )
}
