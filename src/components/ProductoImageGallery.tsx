'use client'
import { useState } from 'react'

interface Props {
  imagenUrl:            string | null
  imagenDimensionesUrl: string | null
  referencia:           string
}

export default function ProductoImageGallery({ imagenUrl, imagenDimensionesUrl, referencia }: Props) {
  const imagenes = [imagenUrl, imagenDimensionesUrl].filter(Boolean) as string[]
  const [idx, setIdx] = useState(0)

  const prev = () => setIdx(i => (i - 1 + imagenes.length) % imagenes.length)
  const next = () => setIdx(i => (i + 1) % imagenes.length)

  const hasDos = imagenes.length >= 2

  return (
    <div className="relative bg-zinc-950 border border-zinc-800 rounded-xl overflow-hidden aspect-square flex items-center justify-center group">
      {imagenes.length === 0 ? (
        <div className="text-center text-zinc-500 p-6">
          <div className="text-6xl mb-3">📦</div>
          <p className="text-xs">Sin imagen</p>
          <p className="text-xs text-zinc-700 mt-1">Edita el producto para agregar una URL de imagen</p>
        </div>
      ) : (
        <>
          <img
            key={imagenes[idx]}
            src={imagenes[idx]}
            alt={`${referencia} — imagen ${idx + 1}`}
            className="w-full h-full object-contain p-4 transition-opacity duration-200"
          />

          {/* Flechas — solo si hay 2 imágenes */}
          {hasDos && (
            <>
              <button
                onClick={prev}
                className="absolute left-2 top-1/2 -translate-y-1/2 bg-black/50 hover:bg-black/75 text-white rounded-full w-8 h-8 flex items-center justify-center text-lg opacity-0 group-hover:opacity-100 transition-opacity"
                aria-label="Imagen anterior"
              >
                ‹
              </button>
              <button
                onClick={next}
                className="absolute right-2 top-1/2 -translate-y-1/2 bg-black/50 hover:bg-black/75 text-white rounded-full w-8 h-8 flex items-center justify-center text-lg opacity-0 group-hover:opacity-100 transition-opacity"
                aria-label="Imagen siguiente"
              >
                ›
              </button>
            </>
          )}

          {/* Indicador de dots + etiqueta */}
          {hasDos && (
            <div className="absolute bottom-3 left-0 right-0 flex flex-col items-center gap-1.5">
              {/* Etiqueta */}
              <span className="text-[10px] text-zinc-400 bg-black/60 px-2 py-0.5 rounded-full">
                {idx === 0 ? 'Foto producto' : 'Dimensiones'}
              </span>
              {/* Dots */}
              <div className="flex gap-1.5">
                {imagenes.map((_, i) => (
                  <button
                    key={i}
                    onClick={() => setIdx(i)}
                    className={`w-2 h-2 rounded-full transition-colors ${i === idx ? 'bg-amber-400' : 'bg-zinc-600 hover:bg-zinc-400'}`}
                    aria-label={`Ver imagen ${i + 1}`}
                  />
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}
