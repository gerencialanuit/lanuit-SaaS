import Link from 'next/link'
import BodegaMovimientoForm from '@/components/BodegaMovimientoForm'

export default function BodegaMovimientoPage() {
  return (
    <div className="flex flex-col min-h-screen max-w-lg mx-auto">

      {/* Header */}
      <div className="px-5 pt-8 pb-4 bg-black border-b border-zinc-900 flex items-center gap-3">
        <Link href="/bodega" className="text-zinc-500 hover:text-zinc-300 transition-colors">←</Link>
        <h1 className="text-base font-bold text-white">Registrar movimiento</h1>
      </div>

      <div className="flex-1 px-4 py-5">
        <BodegaMovimientoForm />
      </div>

      {/* Bottom nav */}
      <div className="border-t border-zinc-900 bg-black px-4 py-3">
        <div className="grid grid-cols-4 gap-1">
          {[
            { href: '/bodega',            icon: '🏠', label: 'Inicio' },
            { href: '/bodega/stock',      icon: '🔍', label: 'Stock' },
            { href: '/bodega/movimiento', icon: '📦', label: 'Mover' },
            { href: '/inventario',        icon: '📊', label: 'Sistema' },
          ].map(item => (
            <Link key={item.href} href={item.href}
              className="flex flex-col items-center gap-1 py-2 rounded-xl hover:bg-zinc-900 transition-colors">
              <span className="text-xl">{item.icon}</span>
              <span className="text-[9px] text-zinc-500">{item.label}</span>
            </Link>
          ))}
        </div>
      </div>

    </div>
  )
}
