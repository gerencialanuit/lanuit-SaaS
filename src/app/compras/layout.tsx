'use client'

import { usePathname } from 'next/navigation'

export default function ComprasLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const pathname = usePathname()

  // Solo mostrar encabezado "Sugerido de Compras" en la página raíz de compras
  // y en la vista de detalle de referencia individual
  const showSugeridoHeader = pathname === '/compras' || /^\/compras\/[^/]+$/.test(pathname) && !pathname.startsWith('/compras/nueva-oc') && !pathname.startsWith('/compras/ordenes') && !pathname.startsWith('/compras/oc-detalle')

  if (!showSugeridoHeader) return <div>{children}</div>

  return (
    <div className="space-y-6">
      {/* Encabezado */}
      <div>
        <h1 className="text-2xl font-bold text-white">Sugerido de Compras</h1>
        <p className="text-zinc-400 text-sm mt-0.5">
          Referencias a comprar según demanda FSM activa y modelo de inventario
        </p>
      </div>

      {/* Contenido */}
      <div>{children}</div>
    </div>
  )
}
