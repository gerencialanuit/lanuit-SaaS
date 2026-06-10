import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Lunix Bodega',
  description: 'App de bodeguero — stock, movimientos y escaneo',
}

/**
 * Layout de la app bodeguero — toma toda la pantalla por encima del layout raíz
 * (sidebar de escritorio queda oculto debajo).
 */
export default function BodegaLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-[9999] bg-zinc-950 text-zinc-100 overflow-y-auto">
      {children}
    </div>
  )
}
