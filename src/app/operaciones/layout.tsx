'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'

export default function OperacionesLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const pathname = usePathname()
  const isOrdenes = pathname.startsWith('/operaciones/ordenes-compra')

  return (
    <div className="space-y-6">
      {/* Encabezado */}
      <div>
        <h1 className="text-2xl font-bold text-white">Órdenes de Compra</h1>
        <p className="text-zinc-400 text-sm mt-0.5">
          Seguimiento y trazabilidad de órdenes de compra desde creación
        </p>
      </div>

      {/* Tabs de navegación */}
      <div className="flex gap-2 border-b border-zinc-800">
        <Link
          href="/operaciones/ordenes-compra"
          className={`px-4 py-3 font-medium text-sm transition-colors ${
            isOrdenes
              ? 'text-amber-400 border-b-2 border-b-amber-400'
              : 'text-zinc-400 hover:text-white'
          }`}>
          📦 Órdenes de Compra
        </Link>
      </div>

      {/* Contenido */}
      <div>{children}</div>
    </div>
  )
}
