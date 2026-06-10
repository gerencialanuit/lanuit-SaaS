'use client'
import { useEffect, useRef, useState } from 'react'

export interface TickerMensaje {
  id: string
  mensaje: string
  orden: number
}

interface Props {
  mensajes: TickerMensaje[]
}

export default function NewsTicker({ mensajes }: Props) {
  const trackRef = useRef<HTMLDivElement>(null)
  const [ready, setReady] = useState(false)

  // Duplicamos el array para loop infinito suave
  const items = mensajes.length > 0 ? mensajes : []

  useEffect(() => {
    if (items.length === 0) return
    setReady(true)
  }, [items.length])

  if (items.length === 0) return null

  // Velocidad: ~80px/s — ajustar con --ticker-duration
  const totalChars = items.reduce((s, m) => s + m.mensaje.length, 0)
  const duration   = Math.max(20, Math.round(totalChars * 0.12))

  return (
    <div className="flex-1 flex items-center overflow-hidden h-full min-w-0">
      {/* Etiqueta estilo Bloomberg */}
      <div className="shrink-0 flex items-center gap-1.5 px-3 h-full bg-amber-500 text-black">
        <span className="text-[10px] font-black tracking-widest uppercase leading-none">Avisos</span>
      </div>

      {/* Pista de scroll */}
      <div className="relative flex-1 overflow-hidden h-full flex items-center bg-zinc-900/60">
        {/* Degradado izquierda */}
        <div className="absolute left-0 top-0 h-full w-8 bg-gradient-to-r from-zinc-900/60 to-transparent z-10 pointer-events-none" />
        {/* Degradado derecha */}
        <div className="absolute right-0 top-0 h-full w-8 bg-gradient-to-l from-zinc-900/60 to-transparent z-10 pointer-events-none" />

        <div
          ref={trackRef}
          className="flex items-center whitespace-nowrap"
          style={{
            animation: ready ? `ticker-scroll ${duration}s linear infinite` : 'none',
          }}
        >
          {/* Primer pase */}
          {items.map((m, i) => (
            <span key={`a-${m.id}`} className="inline-flex items-center">
              <span className="text-xs text-zinc-200 font-medium tracking-wide px-2">{m.mensaje}</span>
              {i < items.length - 1 && (
                <span className="text-amber-500 text-xs mx-3">◆</span>
              )}
            </span>
          ))}
          {/* Separador entre loops */}
          <span className="text-amber-500 text-xs mx-6">◆</span>
          {/* Segundo pase (para loop continuo) */}
          {items.map((m, i) => (
            <span key={`b-${m.id}`} className="inline-flex items-center">
              <span className="text-xs text-zinc-200 font-medium tracking-wide px-2">{m.mensaje}</span>
              {i < items.length - 1 && (
                <span className="text-amber-500 text-xs mx-3">◆</span>
              )}
            </span>
          ))}
          <span className="text-amber-500 text-xs mx-6">◆</span>
        </div>
      </div>

      <style>{`
        @keyframes ticker-scroll {
          0%   { transform: translateX(0); }
          100% { transform: translateX(-50%); }
        }
      `}</style>
    </div>
  )
}
