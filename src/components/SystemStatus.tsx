'use client'
import { useEffect, useState } from 'react'

type Estado = 'checking' | 'online' | 'offline'

export default function SystemStatus() {
  const [estado, setEstado] = useState<Estado>('checking')

  async function check() {
    try {
      // revalidate=60 en el servidor — no usar no-store para aprovechar cache
      const res = await fetch('/api/health')
      setEstado(res.ok ? 'online' : 'offline')
    } catch {
      setEstado('offline')
    }
  }

  useEffect(() => {
    check()
    // Verificar cada 5 minutos en lugar de 30s — el health no cambia tan seguido
    const interval = setInterval(check, 300_000)
    return () => clearInterval(interval)
  }, [])

  const online   = estado === 'online'
  const checking = estado === 'checking'

  return (
    <div className="flex items-center justify-center group-hover/sidebar:justify-start
                    gap-0 group-hover/sidebar:gap-2
                    px-2 group-hover/sidebar:px-4 py-2.5
                    border-b border-zinc-900
                    transition-all duration-300">

      {/* Punto de estado — siempre visible */}
      <span className="relative flex h-2.5 w-2.5 shrink-0">
        {online && (
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-60" />
        )}
        <span className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
          checking
            ? 'bg-zinc-600 animate-pulse'
            : online
              ? 'bg-emerald-500 shadow-[0_0_6px_2px_rgba(16,185,129,0.5)]'
              : 'bg-red-500 shadow-[0_0_6px_2px_rgba(239,68,68,0.5)]'
        }`} />
      </span>

      {/* Texto — solo visible expandido */}
      <span className={`
        whitespace-nowrap overflow-hidden
        w-0 group-hover/sidebar:w-auto
        opacity-0 group-hover/sidebar:opacity-100
        transition-all duration-300
        text-[11px] font-medium
        ${checking ? 'text-zinc-600' : online ? 'text-emerald-500' : 'text-red-500'}
      `}>
        {checking ? 'Verificando...' : online ? 'Sistema activo' : 'Desconectado'}
      </span>
    </div>
  )
}
